import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { playCompletionChime } from '~/lib/sound'
import { elapsedMs, formatDialTime, isCountdownComplete, remainingMs } from '~/lib/time'
import type { DashboardData, TimerMode } from '~/lib/types'
import { getDashboardFn, timerActionFn } from '~/server/timer.functions'
import type { TimerAction } from '~/server/store.server'
import type { ToastMessage } from '~/components/ui'

const SOUND_KEY = 'timer-sound-enabled'
const GOAL_KEY = 'timer-daily-goal-hours'

type TimerContextValue = {
  data: DashboardData
  now: number
  hydrated: boolean
  mode: TimerMode
  focusMinutes: number
  label: string
  category: string
  busy: boolean
  connected: boolean
  theme: 'light' | 'dark'
  soundEnabled: boolean
  goalHours: number
  toast: ToastMessage | null
  setMode: (mode: TimerMode) => void
  setFocusMinutes: (minutes: number) => void
  setLabel: (label: string) => void
  setCategory: (category: string) => void
  setGoalHours: (hours: number) => void
  runAction: (action: TimerAction) => Promise<boolean>
  toggleTheme: () => void
  toggleSound: () => void
  dismissToast: () => void
  notify: (text: string, tone?: ToastMessage['tone']) => void
}

const TimerContext = createContext<TimerContextValue | null>(null)

export function TimerProvider({
  initialData,
  children,
}: {
  initialData: DashboardData
  children: ReactNode
}) {
  const [data, setData] = useState<DashboardData>(initialData)
  const [now, setNow] = useState(() => new Date(initialData.serverNow).getTime())
  const [hydrated, setHydrated] = useState(false)
  const [mode, setMode] = useState<TimerMode>('stopwatch')
  const [focusMinutes, setFocusMinutes] = useState(25)
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState('Deep work')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [connected, setConnected] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [goalHours, setGoalHoursState] = useState(4)

  const timeZone = useRef('UTC')
  const channel = useRef<BroadcastChannel | null>(null)
  const toastSeq = useRef(0)
  const chimePlayedFor = useRef<string | null>(null)
  const lastDayStamp = useRef('')

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    toastSeq.current += 1
    setToast({ id: toastSeq.current, text, tone })
  }, [])

  const dismissToast = useCallback(() => setToast(null), [])

  const refresh = useCallback(async () => {
    try {
      setData(await getDashboardFn({ data: { timeZone: timeZone.current } }))
    } catch {
      notify('Could not refresh. Showing last synced state.', 'error')
    }
  }, [notify])

  useEffect(() => {
    timeZone.current = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    setNow(Date.now())
    setHydrated(true)
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
    try {
      const savedSound = localStorage.getItem(SOUND_KEY)
      if (savedSound === 'false') setSoundEnabled(false)
      const savedGoal = Number(localStorage.getItem(GOAL_KEY))
      if (Number.isFinite(savedGoal) && savedGoal >= 0.5 && savedGoal <= 16) {
        setGoalHoursState(savedGoal)
      }
    } catch { /* ignore storage errors */ }

    void refresh()
    lastDayStamp.current = new Date().toDateString()
    const tick = window.setInterval(() => {
      const ts = Date.now()
      setNow(ts)
      const dayStamp = new Date(ts).toDateString()
      if (lastDayStamp.current && dayStamp !== lastDayStamp.current) {
        lastDayStamp.current = dayStamp
        void refresh()
      }
    }, 200)

    const events = new EventSource('/api/events')
    events.addEventListener('ready', () => setConnected(true))
    events.addEventListener('change', () => void refresh())
    events.onerror = () => setConnected(false)

    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('timer-project')
      channel.current.onmessage = () => void refresh()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now())
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      window.clearInterval(tick)
      events.close()
      channel.current?.close()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const runAction = useCallback(
    async (action: TimerAction): Promise<boolean> => {
      setBusy(true)
      try {
        const next = await timerActionFn({ data: { action, timeZone: timeZone.current } })
        setData(next)
        if (action.type === 'start') {
          setLabel('')
          notify(action.targetMs ? 'Focus session started.' : 'Timer started.')
        } else if (action.type === 'stop') {
          notify('Session saved.')
        } else if (action.type === 'discard') {
          notify('Session discarded.', 'info')
        } else if (action.type === 'pause') {
          notify('Timer paused.', 'info')
        } else if (action.type === 'resume') {
          notify('Timer resumed.')
        } else if (action.type === 'createPreset') {
          notify('Saved timer created.')
        } else if (action.type === 'updatePreset') {
          notify('Saved timer updated.')
        } else if (action.type === 'deletePreset') {
          notify('Saved timer deleted.', 'info')
        } else if (action.type === 'updateSession') {
          notify('Session updated.')
        } else if (action.type === 'logSession') {
          notify('Session logged.')
        } else if (action.type === 'delete') {
          notify('Session deleted.', 'info')
        }
        channel.current?.postMessage({ type: 'changed' })
        return true
      } catch (err) {
        notify(err instanceof Error ? err.message : 'That action did not go through.', 'error')
        await refresh()
        return false
      } finally {
        setBusy(false)
      }
    },
    [notify, refresh],
  )

  // Live tab title + Focus completion chime across all routes
  useEffect(() => {
    const active = data.active
    if (!active) {
      document.title = 'Timer — calm focus tracking'
      chimePlayedFor.current = null
      return
    }
    const remaining = remainingMs(active, now)
    const display = formatDialTime(remaining !== null ? remaining : elapsedMs(active, now))
    if (isCountdownComplete(active, now)) {
      document.title = `Done · ${active.label} — Timer`
      if (soundEnabled && chimePlayedFor.current !== active.id) {
        chimePlayedFor.current = active.id
        playCompletionChime()
        notify(`Focus session complete: ${active.label}`)
      }
    } else if (active.status === 'paused') {
      document.title = `Paused ${display} · ${active.label}`
    } else {
      document.title = `${display} · ${active.label}`
    }
  }, [data.active, now, soundEnabled, notify])

  // Global keyboard shortcuts (no animation triggered)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.code === 'Space') {
        if (!data.active) {
          const input = document.getElementById('timer-label')
          if (input) {
            e.preventDefault()
            input.focus()
          }
          return
        }
        if (target?.tagName === 'BUTTON' || target?.tagName === 'A') return
        e.preventDefault()
        if (busy) return
        if (isCountdownComplete(data.active, Date.now())) {
          void runAction({ type: 'stop' })
        } else {
          void runAction({ type: data.active.status === 'running' ? 'pause' : 'resume' })
        }
      } else if (e.key.toLowerCase() === 's' && data.active && !busy) {
        e.preventDefault()
        void runAction({ type: 'stop' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [data.active, busy, runAction])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      document.documentElement.dataset.theme = next
      document.documentElement.classList.toggle('dark', next === 'dark')
      const color = next === 'dark' ? '#1a1823' : '#f8f7fa'
      document.querySelectorAll('meta[name="theme-color"]').forEach((el) => {
        el.setAttribute('content', color)
      })
      try { localStorage.setItem('timer-theme', next) } catch { /* private mode */ }
      return next
    })
  }, [])

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev
      try { localStorage.setItem(SOUND_KEY, String(next)) } catch { /* private mode */ }
      return next
    })
  }, [])

  const setGoalHours = useCallback((hours: number) => {
    const rounded = Math.min(16, Math.max(0.5, Math.round(hours * 2) / 2))
    setGoalHoursState(rounded)
    try { localStorage.setItem(GOAL_KEY, String(rounded)) } catch { /* private mode */ }
  }, [])

  const value = useMemo<TimerContextValue>(
    () => ({
      data,
      now,
      hydrated,
      mode,
      focusMinutes,
      label,
      category,
      busy,
      connected,
      theme,
      soundEnabled,
      goalHours,
      toast,
      setMode,
      setFocusMinutes,
      setLabel,
      setCategory,
      setGoalHours,
      runAction,
      toggleTheme,
      toggleSound,
      dismissToast,
      notify,
    }),
    [
      data, now, hydrated, mode, focusMinutes, label, category, busy, connected,
      theme, soundEnabled, goalHours, toast, setGoalHours, runAction,
      toggleTheme, toggleSound, dismissToast, notify,
    ],
  )

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>
}

export function useTimer() {
  const ctx = useContext(TimerContext)
  if (!ctx) throw new Error('useTimer must be used inside TimerProvider')
  return ctx
}
