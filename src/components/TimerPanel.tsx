import { useMemo } from 'react'
import { Check, Pause, Play, RotateCcw, Square } from 'lucide-react'
import { CATEGORIES, FOCUS_PRESETS_MIN, type TimerMode, type TimerSession } from '~/lib/types'
import { elapsedMs, formatDialTime, formatDuration, isCountdownComplete, remainingMs } from '~/lib/time'
import { Button, ConfirmButton, StatusPill } from './ui'

type Props = {
  active: TimerSession | null
  now: number
  mode: TimerMode
  focusMinutes: number
  label: string
  category: string
  busy: boolean
  onMode: (m: TimerMode) => void
  onFocusMinutes: (m: number) => void
  onLabel: (v: string) => void
  onCategory: (v: string) => void
  onAction: (type: 'start' | 'pause' | 'resume' | 'stop' | 'discard') => void
}

const CX = 130
const CY = 130
const RING_R = 104
const CIRCUMFERENCE = 2 * Math.PI * RING_R

export function TimerPanel({
  active,
  now,
  mode,
  focusMinutes,
  label,
  category,
  busy,
  onMode,
  onFocusMinutes,
  onLabel,
  onCategory,
  onAction,
}: Props) {
  const ticks = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => {
        const angle = ((i * 6 - 90) * Math.PI) / 180
        const major = i % 5 === 0
        const outer = 122
        const inner = major ? 114 : 117.5
        return {
          i,
          major,
          x1: CX + Math.cos(angle) * inner,
          y1: CY + Math.sin(angle) * inner,
          x2: CX + Math.cos(angle) * outer,
          y2: CY + Math.sin(angle) * outer,
        }
      }),
    [],
  )

  const elapsed = elapsedMs(active, now)
  const isFocusActive = Boolean(active?.targetMs)
  const remaining = remainingMs(active, now)
  const complete = isCountdownComplete(active, now)

  const progress = active
    ? active.targetMs
      ? Math.min(1, elapsed / active.targetMs)
      : (elapsed % 60_000) / 60_000
    : mode === 'focus'
      ? 1
      : 0

  const displayMs = active
    ? remaining !== null
      ? remaining
      : elapsed
    : mode === 'focus'
      ? focusMinutes * 60_000
      : 0

  const displayText = formatDialTime(displayMs)
  const isLong = displayText.length > 5
  const tipAngle = ((progress * 360 - 90) * Math.PI) / 180
  const tipX = CX + Math.cos(tipAngle) * RING_R
  const tipY = CY + Math.sin(tipAngle) * RING_R
  const ringColor = active?.color ?? 'var(--primary)'

  const statusTone = !active
    ? 'neutral'
    : complete
      ? 'done'
      : active.status === 'running'
        ? 'live'
        : 'paused'

  const statusLabel = !active
    ? 'Ready'
    : complete
      ? 'Complete'
      : active.status === 'running'
        ? 'Running'
        : 'Paused'

  const eyebrow = active
    ? active.presetId
      ? 'Saved timer'
      : isFocusActive
        ? 'Focus session'
        : 'Stopwatch'
    : mode === 'focus'
      ? 'Focus timer'
      : 'Stopwatch'

  return (
    <section className="timer-panel" aria-labelledby="timer-heading">
      <div className="timer-top">
        {!active ? (
          <div className="segmented" role="tablist" aria-label="Timer mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'stopwatch'}
              onClick={() => onMode('stopwatch')}
            >
              Stopwatch
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'focus'}
              onClick={() => onMode('focus')}
            >
              Focus
            </button>
          </div>
        ) : (
          <span className="eyebrow" style={{ margin: 0 }}>{eyebrow}</span>
        )}
        <StatusPill tone={statusTone}>{statusLabel}</StatusPill>
      </div>

      <div className="timer-title-block">
        <h1 id="timer-heading" className="timer-heading">
          {active ? active.label : 'What are you working on?'}
        </h1>
      </div>

      <div
        className="dial-wrap"
        aria-label={
          remaining !== null
            ? `${formatDuration(remaining)} remaining`
            : `Elapsed ${formatDuration(elapsed)}`
        }
      >
        <svg className="dial" viewBox="0 0 260 260" role="img" aria-hidden="true">
          {ticks.map((t) => (
            <line
              key={t.i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              className={
                t.i === 0
                  ? 'dial-tick dial-tick-origin'
                  : t.major
                    ? 'dial-tick dial-tick-major'
                    : 'dial-tick'
              }
            />
          ))}
          <circle className="dial-track" cx={CX} cy={CY} r={RING_R} />
          <circle
            className="dial-progress"
            cx={CX}
            cy={CY}
            r={RING_R}
            transform={`rotate(-90 ${CX} ${CY})`}
            stroke={active ? ringColor : mode === 'focus' ? 'var(--separator-strong)' : 'var(--primary)'}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            style={{ opacity: active || mode === 'focus' ? 1 : 0.25 }}
          />
          {active && progress > 0.005 && (
            <circle
              className="dial-tip"
              cx={tipX}
              cy={tipY}
              r={5.5}
              fill={ringColor}
            />
          )}
        </svg>

        <div className="dial-center">
          <time
            className={isLong ? 'dial-elapsed dial-elapsed-compact' : 'dial-elapsed'}
            dateTime={`PT${Math.floor(displayMs / 1000)}S`}
          >
            {displayText}
          </time>
          <span className="dial-caption">
            {active
              ? complete
                ? 'Target reached — save when ready'
                : active.category
              : mode === 'focus'
                ? `${focusMinutes} minute countdown`
                : 'Ready to track'}
          </span>
          {active && active.targetMs && (
            <span className="dial-subcaption">
              {formatDuration(elapsed, false)} elapsed of {Math.round(active.targetMs / 60_000)}m
            </span>
          )}
        </div>
      </div>

      {!active && (
        <form
          className="start-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!label.trim()) return
            onAction('start')
          }}
        >
          <div className="field">
            <label htmlFor="timer-label">Session label</label>
            <input
              id="timer-label"
              name="label"
              value={label}
              maxLength={120}
              onChange={(e) => onLabel(e.target.value)}
              placeholder="Write a focus label"
              autoComplete="off"
            />
          </div>

          {mode === 'focus' && (
            <fieldset className="field">
              <legend>Duration</legend>
              <div className="custom-minutes-row">
                <div className="chip-row" role="radiogroup" aria-label="Focus duration">
                  {FOCUS_PRESETS_MIN.map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={focusMinutes === m}
                      className={focusMinutes === m ? 'chip chip-selected' : 'chip'}
                      onClick={() => onFocusMinutes(m)}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={720}
                  step={1}
                  inputMode="numeric"
                  className="custom-minutes-input"
                  aria-label="Custom minutes"
                  value={focusMinutes}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (Number.isFinite(v)) onFocusMinutes(Math.min(720, Math.max(1, Math.round(v))))
                  }}
                />
              </div>
            </fieldset>
          )}

          <fieldset className="field">
            <legend>Category</legend>
            <div className="chip-row" role="radiogroup" aria-label="Category">
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={category === item}
                  className={category === item ? 'chip chip-selected' : 'chip'}
                  onClick={() => onCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </fieldset>

          <Button
            variant="primary"
            className="main-action"
            type="submit"
            disabled={busy || !label.trim()}
          >
            <Play size={17} fill="currentColor" aria-hidden />
            {mode === 'focus' ? `Start ${focusMinutes}m focus` : 'Start timer'}
          </Button>
        </form>
      )}

      {active && (
        <div className="timer-actions">
          {complete ? (
            <Button
              variant="primary"
              className="main-action"
              disabled={busy}
              onClick={() => onAction('stop')}
            >
              <Check size={18} aria-hidden />
              Complete &amp; save
            </Button>
          ) : active.status === 'running' ? (
            <Button
              variant="primary"
              className="main-action"
              disabled={busy}
              onClick={() => onAction('pause')}
            >
              <Pause size={17} fill="currentColor" aria-hidden />
              Pause
            </Button>
          ) : (
            <Button
              variant="primary"
              className="main-action"
              disabled={busy}
              onClick={() => onAction('resume')}
            >
              <Play size={17} fill="currentColor" aria-hidden />
              Resume
            </Button>
          )}

          {!complete && (
            <Button disabled={busy} onClick={() => onAction('stop')}>
              <Square size={14} fill="currentColor" aria-hidden />
              Stop &amp; save
            </Button>
          )}

          <ConfirmButton
            label="Discard session"
            confirmLabel="Discard"
            variant="ghost"
            disabled={busy}
            icon={<RotateCcw size={16} aria-hidden />}
            onConfirm={() => onAction('discard')}
          />
        </div>
      )}

      <div className="shortcut-row" aria-label="Keyboard shortcuts">
        <span><kbd>Space</kbd> {active ? 'Pause / resume' : 'Focus label'}</span>
        <span><kbd>S</kbd> Stop &amp; save</span>
        <span><kbd>Esc</kbd> Cancel edit</span>
      </div>
    </section>
  )
}
