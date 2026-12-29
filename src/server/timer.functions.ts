import { createServerFn } from '@tanstack/react-start'
import { getDashboard, mutateTimer, type TimerAction } from './store.server'

const UUID_RE = /^[0-9a-f-]{36}$/i
const HEX_RE = /^#[0-9a-f]{6}$/i
const MAX_DURATION_MS = 12 * 3_600_000

function cleanTimeZone(value: unknown) {
  return typeof value === 'string' && value.length < 80 ? value : 'UTC'
}

export const getDashboardFn = createServerFn({ method: 'GET' })
  .validator((data: { timeZone: string }) => ({ timeZone: cleanTimeZone(data?.timeZone) }))
  .handler(({ data }) => getDashboard(data.timeZone))

export const timerActionFn = createServerFn({ method: 'POST' })
  .validator((data: { action: TimerAction; timeZone: string }) => {
    const action = data.action
    const timeZone = cleanTimeZone(data.timeZone)

    if (action.type === 'createPreset') {
      const name = action.name.trim().slice(0, 60)
      const category = action.category.trim().slice(0, 60)
      if (!name || !category || !HEX_RE.test(action.color)) {
        throw new Error('Give the saved timer a name, category and colour.')
      }
      return { action: { type: 'createPreset' as const, name, category, color: action.color }, timeZone }
    }

    if (action.type === 'updatePreset') {
      const name = action.name.trim().slice(0, 60)
      const category = action.category.trim().slice(0, 60)
      if (!UUID_RE.test(action.id) || !name || !category || !HEX_RE.test(action.color)) {
        throw new Error('Enter a valid name, category and colour.')
      }
      return { action: { type: 'updatePreset' as const, id: action.id, name, category, color: action.color }, timeZone }
    }

    if (action.type === 'deletePreset') {
      if (!UUID_RE.test(action.id)) throw new Error('Invalid saved timer.')
      return { action, timeZone }
    }

    if (action.type === 'start') {
      const label = action.label.trim().slice(0, 120)
      const category = action.category.trim().slice(0, 60)
      if (!action.presetId && (!label || !category)) {
        throw new Error('Add a label and category before starting.')
      }
      if (action.presetId && !UUID_RE.test(action.presetId)) {
        throw new Error('Invalid saved timer.')
      }
      let targetMs: number | null = null
      if (action.targetMs !== null && action.targetMs !== undefined) {
        if (!Number.isFinite(action.targetMs) || action.targetMs < 60_000 || action.targetMs > MAX_DURATION_MS) {
          throw new Error('Focus duration must be between 1 minute and 12 hours.')
        }
        targetMs = Math.round(action.targetMs)
      }
      return {
        action: { type: 'start' as const, label, category, presetId: action.presetId ?? null, targetMs },
        timeZone,
      }
    }

    if (action.type === 'updateSession') {
      const label = action.label.trim().slice(0, 120)
      const category = action.category.trim().slice(0, 60)
      if (!UUID_RE.test(action.id) || !label || !category) {
        throw new Error('Enter a label and category.')
      }
      return { action: { type: 'updateSession' as const, id: action.id, label, category }, timeZone }
    }

    if (action.type === 'logSession') {
      const label = action.label.trim().slice(0, 120)
      const category = action.category.trim().slice(0, 60)
      if (!label || !category) throw new Error('Add a label and category before saving.')
      if (!Number.isFinite(action.durationMs) || action.durationMs < 60_000 || action.durationMs > MAX_DURATION_MS) {
        throw new Error('Duration must be between 1 minute and 12 hours.')
      }
      const parsedStart = new Date(action.startedAt)
      if (Number.isNaN(parsedStart.getTime())) {
        throw new Error('Pick a valid start time.')
      }
      if (action.presetId && !UUID_RE.test(action.presetId)) {
        throw new Error('Invalid saved timer.')
      }
      return {
        action: {
          type: 'logSession' as const,
          label,
          category,
          durationMs: Math.round(action.durationMs),
          startedAt: parsedStart.toISOString(),
          presetId: action.presetId ?? null,
        },
        timeZone,
      }
    }

    if (action.type === 'delete') {
      if (!UUID_RE.test(action.id)) throw new Error('Invalid session.')
      return { action, timeZone }
    }

    if (!['pause', 'resume', 'stop', 'discard'].includes(action.type)) {
      throw new Error('Invalid action.')
    }
    return { action, timeZone }
  })
  .handler(({ data }) => mutateTimer(data.action, data.timeZone))
