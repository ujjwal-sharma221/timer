import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Play, Plus } from 'lucide-react'
import { TimerPanel } from '~/components/TimerPanel'
import { useTimer } from '~/lib/timer-context'
import { elapsedMs, formatHuman } from '~/lib/time'

export const Route = createFileRoute('/')({
  component: TimerPage,
})

function TimerPage() {
  const {
    data,
    now,
    mode,
    focusMinutes,
    label,
    category,
    busy,
    goalHours,
    setMode,
    setFocusMinutes,
    setLabel,
    setCategory,
    runAction,
  } = useTimer()

  const focusTargetMs = mode === 'focus' ? focusMinutes * 60_000 : null
  const todayTotalMs = data.stats.today.totalMs
  const todayGoalMs = goalHours * 3_600_000
  const goalPct = Math.min(100, Math.round((todayTotalMs / todayGoalMs) * 100))

  // Compute live elapsed contribution inside today's display for a quiet pulse
  const hasPresets = data.presets.length > 0
  const liveLabel = data.active ? formatHuman(elapsedMs(data.active, now)) : null

  return (
    <div className="focus-page">
      <TimerPanel
        active={data.active}
        now={now}
        mode={mode}
        focusMinutes={focusMinutes}
        label={label}
        category={category}
        busy={busy}
        onMode={setMode}
        onFocusMinutes={setFocusMinutes}
        onLabel={setLabel}
        onCategory={setCategory}
        onAction={(type) =>
          void runAction(
            type === 'start'
              ? { type, label, category, targetMs: focusTargetMs }
              : { type },
          )
        }
      />

      {!data.active && hasPresets && (
        <section className="quick-presets" aria-label="Quick start saved timers">
          <div className="quick-presets-head">
            <span>Quick start</span>
            <Link to="/timers" className="text-link">
              Manage
              <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          <div className="quick-presets-row">
            {data.presets.slice(0, 6).map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="quick-preset-chip"
                disabled={busy}
                onClick={() =>
                  void runAction({
                    type: 'start',
                    label: preset.name,
                    category: preset.category,
                    presetId: preset.id,
                    targetMs: focusTargetMs,
                  })
                }
              >
                <span className="preset-dot" style={{ background: preset.color }} aria-hidden />
                <span className="quick-preset-name">{preset.name}</span>
                <Play size={11} fill="currentColor" className="quick-preset-play" aria-hidden />
              </button>
            ))}
            <Link to="/timers" className="quick-preset-chip quick-preset-add">
              <Plus size={14} aria-hidden />
              <span>New</span>
            </Link>
          </div>
        </section>
      )}

      <Link to="/insights" className="today-strip" aria-label="View today's insights">
        <div className="today-strip-copy">
          <strong>Today</strong>
          <span>
            {formatHuman(todayTotalMs)} of {goalHours}h goal
            {' · '}
            {data.stats.today.sessions} {data.stats.today.sessions === 1 ? 'session' : 'sessions'}
            {liveLabel && data.active ? ` · ${liveLabel} active` : ''}
          </span>
        </div>
        <div className="today-strip-right">
          <div className="today-strip-bar" aria-hidden>
            <i style={{ width: todayTotalMs > 0 ? `${Math.max(4, goalPct)}%` : '0%' }} />
          </div>
          <span className="today-strip-pct">{goalPct}%</span>
          <ArrowRight size={14} aria-hidden />
        </div>
      </Link>
    </div>
  )
}
