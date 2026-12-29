export type SessionStatus = 'running' | 'paused' | 'completed'

export type TimerMode = 'stopwatch' | 'focus'

export type TimerPreset = {
  id: string
  name: string
  category: string
  color: string
  createdAt: string
}

export type TimerSession = {
  id: string
  presetId: string | null
  label: string
  category: string
  color: string | null
  status: SessionStatus
  startedAt: string
  endedAt: string | null
  accumulatedMs: number
  targetMs: number | null
  lastResumedAt: string | null
  createdAt: string
  updatedAt: string
}

export type PeriodStats = {
  totalMs: number
  sessions: number
  averageMs: number
}

export type PresetStat = {
  presetId: string | null
  name: string
  color: string | null
  totalMs: number
  sessions: number
}

export type DashboardData = {
  mode: 'database' | 'memory'
  active: TimerSession | null
  presets: TimerPreset[]
  recent: TimerSession[]
  timeline: TimerSession[]
  stats: {
    today: PeriodStats
    week: PeriodStats
    month: PeriodStats
  }
  categories: Array<{ category: string; totalMs: number }>
  presetStats: PresetStat[]
  serverNow: string
}

export const CATEGORIES = ['Deep work', 'Study', 'Build', 'Read', 'Admin', 'Other'] as const

export const PRESET_COLORS = [
  '#8a79ab',
  '#2563eb',
  '#7c3aed',
  '#c2410c',
  '#be185d',
  '#0f766e',
  '#b45309',
  '#475569',
] as const

export const FOCUS_PRESETS_MIN = [15, 25, 45, 60] as const
