import type { TimerSession } from './types'

export function elapsedMs(session: TimerSession | null, now = Date.now()) {
  if (!session) return 0
  const running = session.status === 'running' && session.lastResumedAt
    ? Math.max(0, now - new Date(session.lastResumedAt).getTime())
    : 0
  return session.accumulatedMs + running
}

/**
 * Wall-clock end timestamp for a session. For completed sessions with an
 * endedAt timestamp, uses endedAt; otherwise falls back to startedAt + elapsed
 * (completed without endedAt) or `now` (active running/paused session).
 */
export function sessionEndMs(session: TimerSession, now = Date.now()) {
  const startMs = new Date(session.startedAt).getTime()
  if (session.status === 'completed') {
    if (session.endedAt) return Math.max(startMs, new Date(session.endedAt).getTime())
    return startMs + elapsedMs(session, now)
  }
  return Math.max(startMs, now)
}

/**
 * Returns how many tracked milliseconds of `session` belong to [windowStart, windowEnd).
 *
 * Continuous sessions (e.g. 11:40 PM -> 1:00 AM) get the exact overlap on each day.
 * Sessions that were paused during a multi-day span prorate their actual tracked
 * `elapsedMs` proportionally across the overlapping windows so totals across days
 * always sum to the session's real tracked duration without double-counting pauses.
 */
export function sessionOverlapMs(
  session: TimerSession,
  windowStart: number,
  windowEnd: number,
  now = Date.now(),
) {
  const trackedMs = elapsedMs(session, now)
  if (trackedMs <= 0) return 0

  const startMs = new Date(session.startedAt).getTime()
  const endMs = sessionEndMs(session, now)
  const wallSpanMs = endMs - startMs

  if (wallSpanMs <= 0) {
    return startMs >= windowStart && startMs < windowEnd ? trackedMs : 0
  }

  const overlapStart = Math.max(startMs, windowStart)
  const overlapEnd = Math.min(endMs, windowEnd)
  const overlapMs = Math.max(0, overlapEnd - overlapStart)
  if (overlapMs <= 0) return 0

  return trackedMs * (overlapMs / wallSpanMs)
}

export type DaySlice = {
  session: TimerSession
  dayStartMs: number
  dayEndMs: number
  sliceStartMs: number
  sliceEndMs: number
  trackedSliceMs: number
  leftPct: number
  widthPct: number
  continuedFromPrev: boolean
  continuesIntoNext: boolean
}

/**
 * Computes the visual + tracked slice of `session` within the local calendar day
 * [dayStartMs, dayEndMs), or null if the session doesn't overlap that day.
 */
export function sliceSessionForDay(
  session: TimerSession,
  dayStartMs: number,
  dayEndMs: number,
  now = Date.now(),
): DaySlice | null {
  const startMs = new Date(session.startedAt).getTime()
  const endMs = sessionEndMs(session, now)
  const effectiveEnd = Math.max(endMs, startMs + elapsedMs(session, now))

  const sliceStartMs = Math.max(startMs, dayStartMs)
  const sliceEndMs = Math.min(effectiveEnd, dayEndMs)
  if (sliceEndMs <= sliceStartMs && !(startMs >= dayStartMs && startMs < dayEndMs)) {
    return null
  }

  const dayDuration = Math.max(1, dayEndMs - dayStartMs)
  const leftPct = Math.max(0, Math.min(99.2, ((sliceStartMs - dayStartMs) / dayDuration) * 100))
  const rawWidthPct = ((sliceEndMs - sliceStartMs) / dayDuration) * 100
  const widthPct = Math.max(1.2, Math.min(100 - leftPct, rawWidthPct))

  return {
    session,
    dayStartMs,
    dayEndMs,
    sliceStartMs,
    sliceEndMs,
    trackedSliceMs: sessionOverlapMs(session, dayStartMs, dayEndMs, now),
    leftPct,
    widthPct,
    continuedFromPrev: startMs < dayStartMs,
    continuesIntoNext: effectiveEnd > dayEndMs,
  }
}

export function isMultiDaySession(session: TimerSession, now = Date.now()) {
  const start = new Date(session.startedAt)
  const end = new Date(sessionEndMs(session, now))
  return (
    start.getFullYear() !== end.getFullYear() ||
    start.getMonth() !== end.getMonth() ||
    start.getDate() !== end.getDate()
  )
}

export function remainingMs(session: TimerSession | null, now = Date.now()) {
  if (!session || !session.targetMs) return null
  return Math.max(0, session.targetMs - elapsedMs(session, now))
}

export function isCountdownComplete(session: TimerSession | null, now = Date.now()) {
  if (!session || !session.targetMs) return false
  return elapsedMs(session, now) >= session.targetMs
}

export function formatDuration(ms: number, withSeconds = true) {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const base = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  return withSeconds ? `${base}:${String(seconds).padStart(2, '0')}` : base
}

export function formatDialTime(ms: number) {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatHuman(ms: number) {
  if (ms <= 0) return '0m'
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

export function formatClock(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function formatClockSeconds(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

export function formatDateTime(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)

  if (sameDay) return `Today, ${time}`
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`
  const day = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date)
  return `${day}, ${time}`
}

export function formatTimeRange(startIso: string, endOrDuration: number | string) {
  const start = new Date(startIso)
  const end = typeof endOrDuration === 'string'
    ? new Date(endOrDuration)
    : new Date(start.getTime() + endOrDuration)
  const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
  const crossDay =
    start.getFullYear() !== end.getFullYear() ||
    start.getMonth() !== end.getMonth() ||
    start.getDate() !== end.getDate()

  if (!crossDay) {
    return `${timeFmt.format(start)} – ${timeFmt.format(end)}`
  }
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
  return `${dayFmt.format(start)} ${timeFmt.format(start)} – ${dayFmt.format(end)} ${timeFmt.format(end)}`
}

export function formatSessionWhen(session: TimerSession, now = Date.now()) {
  if (!isMultiDaySession(session, now)) {
    return formatDateTime(session.startedAt)
  }
  const startLabel = formatDateTime(session.startedAt)
  const end = new Date(sessionEndMs(session, now))
  const endTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(end)
  const startMidnight = new Date(session.startedAt)
  startMidnight.setHours(0, 0, 0, 0)
  const endMidnight = new Date(end)
  endMidnight.setHours(0, 0, 0, 0)
  const dayDiff = Math.round((endMidnight.getTime() - startMidnight.getTime()) / 86_400_000)
  return `${startLabel} – ${endTime}${dayDiff > 0 ? ` (+${dayDiff}d)` : ''}`
}

export function toLocalDateTimeInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function escapeCsvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export function sessionsToCsv(sessions: TimerSession[]) {
  const header = ['Label', 'Category', 'Type', 'Started', 'Ended', 'Duration (seconds)', 'Duration']
  const rows = sessions.map((s) => {
    const ms = elapsedMs(s)
    return [
      s.label,
      s.category,
      s.presetId ? 'Saved timer' : s.targetMs ? 'Focus' : 'Independent',
      s.startedAt,
      s.endedAt ?? '',
      String(Math.round(ms / 1000)),
      formatDuration(ms),
    ].map(escapeCsvCell).join(',')
  })
  return [header.map(escapeCsvCell).join(','), ...rows].join('\n')
}
