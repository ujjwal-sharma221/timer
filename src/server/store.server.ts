import { randomUUID } from 'node:crypto'
import pg from 'pg'
import type { DashboardData, PeriodStats, PresetStat, TimerPreset, TimerSession } from '~/lib/types'
import { elapsedMs, sessionEndMs, sessionOverlapMs } from '~/lib/time'
import { broadcastTimerChange } from './events.server'

const { Pool } = pg

type Row = {
  id: string
  preset_id: string | null
  label: string
  category: string
  color: string | null
  status: TimerSession['status']
  started_at: Date
  ended_at: Date | null
  accumulated_ms: string
  target_ms: string | null
  last_resumed_at: Date | null
  created_at: Date
  updated_at: Date
}

type PresetRow = {
  id: string
  name: string
  category: string
  color: string
  created_at: Date
}

const globalState = globalThis as typeof globalThis & {
  __timerPool?: pg.Pool
  __timerSchemaReady?: Promise<void>
  __timerMemorySessions?: TimerSession[]
  __timerMemoryPresets?: TimerPreset[]
}

function pool() {
  if (!process.env.DATABASE_URL) return null
  globalState.__timerPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
  })
  return globalState.__timerPool
}

async function ensureSchema(db: pg.Pool) {
  globalState.__timerSchemaReady ??= (async () => {
    await db.query(`
      CREATE TABLE IF NOT EXISTS timer_sessions (
        id UUID PRIMARY KEY,
        label TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
        category TEXT NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
        status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'completed')),
        started_at TIMESTAMPTZ NOT NULL,
        ended_at TIMESTAMPTZ,
        accumulated_ms BIGINT NOT NULL DEFAULT 0 CHECK (accumulated_ms >= 0),
        target_ms BIGINT CHECK (target_ms IS NULL OR target_ms > 0),
        last_resumed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS timer_presets (
        id UUID PRIMARY KEY,
        name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
        category TEXT NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
        color TEXT NOT NULL CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE timer_sessions ADD COLUMN IF NOT EXISTS preset_id UUID REFERENCES timer_presets(id) ON DELETE SET NULL;
      ALTER TABLE timer_sessions ADD COLUMN IF NOT EXISTS color TEXT;
      ALTER TABLE timer_sessions ADD COLUMN IF NOT EXISTS target_ms BIGINT;
      CREATE INDEX IF NOT EXISTS timer_sessions_started_at_idx ON timer_sessions (started_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS timer_sessions_one_active_idx
        ON timer_sessions ((1)) WHERE status IN ('running', 'paused');
    `)
  })().catch((error) => {
    globalState.__timerSchemaReady = undefined
    throw error
  })
  return globalState.__timerSchemaReady
}

function mapRow(row: Row): TimerSession {
  return {
    id: row.id,
    presetId: row.preset_id,
    label: row.label,
    color: row.color,
    category: row.category,
    status: row.status,
    startedAt: row.started_at.toISOString(),
    endedAt: row.ended_at?.toISOString() ?? null,
    accumulatedMs: Number(row.accumulated_ms),
    targetMs: row.target_ms ? Number(row.target_ms) : null,
    lastResumedAt: row.last_resumed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

function mapPreset(row: PresetRow): TimerPreset {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    color: row.color,
    createdAt: row.created_at.toISOString(),
  }
}

function memorySessions(): TimerSession[] {
  globalState.__timerMemorySessions ??= []
  return globalState.__timerMemorySessions
}

function memoryPresets(): TimerPreset[] {
  globalState.__timerMemoryPresets ??= []
  return globalState.__timerMemoryPresets
}

async function withStore<T>(
  dbWork: (db: pg.Pool) => Promise<T>,
  memoryWork: (sessions: TimerSession[], presets: TimerPreset[]) => T,
): Promise<{ mode: 'database' | 'memory'; value: T }> {
  const db = pool()
  if (!db) return { mode: 'memory', value: memoryWork(memorySessions(), memoryPresets()) }
  try {
    await ensureSchema(db)
    return { mode: 'database', value: await dbWork(db) }
  } catch (error) {
    // Re-throw user-facing validation / uniqueness errors instead of masking them
    if (error instanceof Error && (error as { code?: string }).code === '23505') {
      throw new Error('Stop the current timer before starting a new one.')
    }
    if (error instanceof Error && (
      error.message.includes('no longer exists') ||
      error.message.includes('Stop the current timer')
    )) {
      throw error
    }
    console.error('[timer] Database unavailable, using empty in-memory store.', error)
    return { mode: 'memory', value: memoryWork(memorySessions(), memoryPresets()) }
  }
}

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: get('weekday'),
  }
}

function zonedMidnight(year: number, month: number, day: number, timeZone: string) {
  let utc = Date.UTC(year, month - 1, day)
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(utc))
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
    const represented = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
    utc += Date.UTC(year, month - 1, day) - represented
  }
  return new Date(utc)
}

function boundaries(timeZone: string) {
  const safeZone = (() => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone })
      return timeZone
    } catch {
      return 'UTC'
    }
  })()
  const now = new Date()
  const p = zonedParts(now, safeZone)
  const today = zonedMidnight(p.year, p.month, p.day, safeZone)
  const weekdayIndex = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday)
  const weekDate = new Date(Date.UTC(p.year, p.month - 1, p.day - Math.max(0, weekdayIndex)))
  const week = zonedMidnight(weekDate.getUTCFullYear(), weekDate.getUTCMonth() + 1, weekDate.getUTCDate(), safeZone)
  const month = zonedMidnight(p.year, p.month, 1, safeZone)
  const timelineDate = new Date(Date.UTC(p.year, p.month - 1, p.day - 6))
  const timelineStart = zonedMidnight(
    timelineDate.getUTCFullYear(),
    timelineDate.getUTCMonth() + 1,
    timelineDate.getUTCDate(),
    safeZone,
  )
  return { today, week, month, timelineStart }
}

function statsFor(sessions: TimerSession[], from: Date, now: number): PeriodStats {
  const fromMs = from.getTime()
  let totalMs = 0
  let count = 0
  for (const s of sessions) {
    const overlap = sessionOverlapMs(s, fromMs, Infinity, now)
    if (overlap > 0) {
      totalMs += overlap
      count += 1
    }
  }
  return {
    totalMs,
    sessions: count,
    averageMs: count ? totalMs / count : 0,
  }
}

function dashboard(
  mode: 'database' | 'memory',
  sessions: TimerSession[],
  presets: TimerPreset[],
  timeZone: string,
): DashboardData {
  const sorted = [...sessions].sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt))
  const now = Date.now()
  const b = boundaries(timeZone)
  const monthStartMs = b.month.getTime()
  const timelineStartMs = b.timelineStart.getTime()
  const presetsById = new Map(presets.map((p) => [p.id, p]))

  const categoryMap = new Map<string, number>()
  const presetMap = new Map<string, PresetStat>()
  for (const s of sorted) {
    const monthOverlap = sessionOverlapMs(s, monthStartMs, Infinity, now)
    if (monthOverlap <= 0) continue

    categoryMap.set(s.category, (categoryMap.get(s.category) ?? 0) + monthOverlap)

    const key = s.presetId ?? 'independent'
    const currentPreset = s.presetId ? presetsById.get(s.presetId) : undefined
    const entry = presetMap.get(key) ?? {
      presetId: s.presetId,
      name: currentPreset?.name ?? (s.presetId ? s.label : 'Independent'),
      color: currentPreset?.color ?? s.color,
      totalMs: 0,
      sessions: 0,
    }
    entry.totalMs += monthOverlap
    entry.sessions += 1
    presetMap.set(key, entry)
  }

  return {
    mode,
    presets,
    // Include any session whose end extends into the 7-day timeline window
    // (e.g. started at 11:40 PM the night before day 1 and ran into day 1).
    timeline: sorted.filter((s) => sessionEndMs(s, now) > timelineStartMs),
    presetStats: [...presetMap.values()].sort((a, b2) => b2.totalMs - a.totalMs),
    active: sorted.find((s) => s.status !== 'completed') ?? null,
    recent: sorted.filter((s) => s.status === 'completed').slice(0, 60),
    stats: {
      today: statsFor(sorted, b.today, now),
      week: statsFor(sorted, b.week, now),
      month: statsFor(sorted, b.month, now),
    },
    categories: [...categoryMap]
      .map(([category, totalMs]) => ({ category, totalMs }))
      .sort((a, b2) => b2.totalMs - a.totalMs)
      .slice(0, 6),
    serverNow: new Date(now).toISOString(),
  }
}

async function queryState(db: pg.Pool) {
  const { rows } = await db.query<Row>(
    `SELECT * FROM timer_sessions
     WHERE COALESCE(ended_at, now()) >= now() - interval '70 days' OR status <> 'completed'
     ORDER BY started_at DESC LIMIT 500`,
  )
  const presetRows = await db.query<PresetRow>('SELECT * FROM timer_presets ORDER BY created_at ASC')
  return {
    sessions: rows.map(mapRow),
    presets: presetRows.rows.map(mapPreset),
  }
}

export async function getDashboard(timeZone: string): Promise<DashboardData> {
  const result = await withStore(
    (db) => queryState(db),
    (sessions, presets) => ({ sessions, presets }),
  )
  return dashboard(result.mode, result.value.sessions, result.value.presets, timeZone)
}

export type TimerAction =
  | { type: 'start'; label: string; category: string; presetId?: string | null; targetMs?: number | null }
  | { type: 'createPreset'; name: string; category: string; color: string }
  | { type: 'updatePreset'; id: string; name: string; category: string; color: string }
  | { type: 'deletePreset'; id: string }
  | { type: 'updateSession'; id: string; label: string; category: string }
  | { type: 'logSession'; label: string; category: string; durationMs: number; startedAt: string; presetId?: string | null }
  | { type: 'pause' | 'resume' | 'stop' | 'discard' }
  | { type: 'delete'; id: string }

export async function mutateTimer(action: TimerAction, timeZone: string): Promise<DashboardData> {
  const now = new Date()
  const result = await withStore(
    async (db) => {
      if (action.type === 'createPreset') {
        await db.query(
          `INSERT INTO timer_presets (id, name, category, color) VALUES ($1, $2, $3, $4)`,
          [randomUUID(), action.name, action.category, action.color],
        )
      } else if (action.type === 'updatePreset') {
        await db.query(
          `UPDATE timer_presets SET name = $2, category = $3, color = $4 WHERE id = $1`,
          [action.id, action.name, action.category, action.color],
        )
        await db.query(
          `UPDATE timer_sessions SET color = $2 WHERE preset_id = $1`,
          [action.id, action.color],
        )
      } else if (action.type === 'deletePreset') {
        await db.query(`DELETE FROM timer_presets WHERE id = $1`, [action.id])
      } else if (action.type === 'start') {
        let label = action.label
        let category = action.category
        let color: string | null = null
        if (action.presetId) {
          const preset = await db.query<PresetRow>('SELECT * FROM timer_presets WHERE id = $1', [action.presetId])
          if (!preset.rows[0]) throw new Error('That saved timer no longer exists.')
          label = preset.rows[0].name
          category = preset.rows[0].category
          color = preset.rows[0].color
        }
        await db.query(
          `INSERT INTO timer_sessions
             (id, preset_id, label, category, color, status, started_at, accumulated_ms, target_ms, last_resumed_at)
           VALUES ($1, $2, $3, $4, $5, 'running', $6, 0, $7, $6)`,
          [randomUUID(), action.presetId ?? null, label, category, color, now, action.targetMs ?? null],
        )
      } else if (action.type === 'pause') {
        await db.query(
          `UPDATE timer_sessions SET
             accumulated_ms = accumulated_ms + GREATEST(0, EXTRACT(EPOCH FROM ($1::timestamptz - last_resumed_at)) * 1000)::bigint,
             status = 'paused', last_resumed_at = NULL, updated_at = $1
           WHERE status = 'running'`,
          [now],
        )
      } else if (action.type === 'resume') {
        await db.query(
          `UPDATE timer_sessions SET status = 'running', last_resumed_at = $1, updated_at = $1 WHERE status = 'paused'`,
          [now],
        )
      } else if (action.type === 'stop') {
        await db.query(
          `UPDATE timer_sessions SET
             accumulated_ms = accumulated_ms + CASE WHEN status = 'running'
               THEN GREATEST(0, EXTRACT(EPOCH FROM ($1::timestamptz - last_resumed_at)) * 1000)::bigint ELSE 0 END,
             status = 'completed', ended_at = $1, last_resumed_at = NULL, updated_at = $1
           WHERE status IN ('running', 'paused')`,
          [now],
        )
      } else if (action.type === 'discard') {
        await db.query(`DELETE FROM timer_sessions WHERE status IN ('running', 'paused')`)
      } else if (action.type === 'updateSession') {
        await db.query(
          `UPDATE timer_sessions SET label = $2, category = $3, updated_at = $4 WHERE id = $1 AND status = 'completed'`,
          [action.id, action.label, action.category, now],
        )
      } else if (action.type === 'logSession') {
        let color: string | null = null
        let category = action.category
        if (action.presetId) {
          const preset = await db.query<PresetRow>('SELECT * FROM timer_presets WHERE id = $1', [action.presetId])
          if (preset.rows[0]) {
            color = preset.rows[0].color
            category = preset.rows[0].category
          }
        }
        const started = new Date(action.startedAt)
        const ended = new Date(started.getTime() + action.durationMs)
        await db.query(
          `INSERT INTO timer_sessions
             (id, preset_id, label, category, color, status, started_at, ended_at, accumulated_ms, target_ms, last_resumed_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, 'completed', $6, $7, $8, NULL, NULL, $9, $9)`,
          [randomUUID(), action.presetId ?? null, action.label, category, color, started, ended, action.durationMs, now],
        )
      } else if (action.type === 'delete') {
        await db.query(`DELETE FROM timer_sessions WHERE id = $1 AND status = 'completed'`, [action.id])
      }
      return queryState(db)
    },
    (sessions, presets) => {
      const active = sessions.find((s) => s.status !== 'completed')
      if (action.type === 'createPreset') {
        presets.push({
          id: randomUUID(),
          name: action.name,
          category: action.category,
          color: action.color,
          createdAt: now.toISOString(),
        })
      } else if (action.type === 'updatePreset') {
        const preset = presets.find((x) => x.id === action.id)
        if (!preset) throw new Error('That saved timer no longer exists.')
        preset.name = action.name
        preset.category = action.category
        preset.color = action.color
        for (const s of sessions) {
          if (s.presetId === action.id) s.color = action.color
        }
      } else if (action.type === 'deletePreset') {
        const i = presets.findIndex((x) => x.id === action.id)
        if (i >= 0) presets.splice(i, 1)
      } else if (action.type === 'start') {
        if (active) throw new Error('Stop the current timer before starting a new one.')
        const preset = action.presetId ? presets.find((x) => x.id === action.presetId) : undefined
        if (action.presetId && !preset) throw new Error('That saved timer no longer exists.')
        sessions.unshift({
          id: randomUUID(),
          presetId: preset?.id ?? null,
          label: preset?.name ?? action.label,
          category: preset?.category ?? action.category,
          color: preset?.color ?? null,
          status: 'running',
          startedAt: now.toISOString(),
          endedAt: null,
          accumulatedMs: 0,
          targetMs: action.targetMs ?? null,
          lastResumedAt: now.toISOString(),
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        })
      } else if (active && action.type === 'pause' && active.status === 'running') {
        active.accumulatedMs = elapsedMs(active, now.getTime())
        active.status = 'paused'
        active.lastResumedAt = null
        active.updatedAt = now.toISOString()
      } else if (active && action.type === 'resume' && active.status === 'paused') {
        active.status = 'running'
        active.lastResumedAt = now.toISOString()
        active.updatedAt = now.toISOString()
      } else if (active && action.type === 'stop') {
        active.accumulatedMs = elapsedMs(active, now.getTime())
        active.status = 'completed'
        active.endedAt = now.toISOString()
        active.lastResumedAt = null
        active.updatedAt = now.toISOString()
      } else if (active && action.type === 'discard') {
        sessions.splice(sessions.indexOf(active), 1)
      } else if (action.type === 'updateSession') {
        const session = sessions.find((s) => s.id === action.id && s.status === 'completed')
        if (session) {
          session.label = action.label
          session.category = action.category
          session.updatedAt = now.toISOString()
        }
      } else if (action.type === 'logSession') {
        const preset = action.presetId ? presets.find((x) => x.id === action.presetId) : undefined
        const started = new Date(action.startedAt)
        const ended = new Date(started.getTime() + action.durationMs)
        sessions.unshift({
          id: randomUUID(),
          presetId: preset?.id ?? null,
          label: action.label,
          category: preset?.category ?? action.category,
          color: preset?.color ?? null,
          status: 'completed',
          startedAt: started.toISOString(),
          endedAt: ended.toISOString(),
          accumulatedMs: action.durationMs,
          targetMs: null,
          lastResumedAt: null,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        })
      } else if (action.type === 'delete') {
        const i = sessions.findIndex((s) => s.id === action.id && s.status === 'completed')
        if (i >= 0) sessions.splice(i, 1)
      }
      return { sessions, presets }
    },
  )
  broadcastTimerChange()
  return dashboard(result.mode, result.value.sessions, result.value.presets, timeZone)
}
