import { useState } from 'react'
import type { TimerSession } from '~/lib/types'
import { useTimer } from '~/lib/timer-context'
import {
  elapsedMs,
  formatHuman,
  formatTimeRange,
  sessionEndMs,
  sliceSessionForDay,
  type DaySlice,
} from '~/lib/time'
import { Panel } from './ui'

function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

export function TimelinePanel({ sessions, now }: { sessions: TimerSession[]; now: number }) {
  const { hydrated } = useTimer()
  const [inspected, setInspected] = useState<DaySlice | null>(null)
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null)

  if (!hydrated) {
    return (
      <Panel title="Timeline" subtitle="Last 7 days · overnight sessions split at midnight">
        <div className="timeline-scale" aria-hidden>
          <span>12a</span>
          <span>6a</span>
          <span>12p</span>
          <span>6p</span>
          <span>12a</span>
        </div>
        <div className="timeline-days" aria-hidden>
          {Array.from({ length: 7 }, (_, i) => (
            <div className="timeline-row" key={i}>
              <div className="timeline-day">
                <strong>{i === 6 ? 'Today' : '—'}</strong>
                <span>—</span>
              </div>
              <div className="timeline-track" />
            </div>
          ))}
        </div>
      </Panel>
    )
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (6 - i))
    const end = new Date(start)
    end.setDate(start.getDate() + 1)
    return {
      key: dayKey(start),
      start,
      startMs: start.getTime(),
      endMs: end.getTime(),
      isToday: i === 6,
    }
  })

  const slicesByDay = new Map<string, DaySlice[]>()
  for (const day of days) {
    const daySlices: DaySlice[] = []
    for (const session of sessions) {
      const slice = sliceSessionForDay(session, day.startMs, day.endMs, now)
      if (slice) daySlices.push(slice)
    }
    slicesByDay.set(day.key, daySlices)
  }

  const today = days[6]
  const todayDuration = Math.max(1, today.endMs - today.startMs)
  const nowPercent = Math.max(0, Math.min(100, ((now - today.startMs) / todayDuration) * 100))

  const dayLabel = (date: Date, isToday: boolean) =>
    isToday
      ? 'Today'
      : new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date)

  const selectedSlices = selectedDayKey ? (slicesByDay.get(selectedDayKey) ?? []) : []
  const selectedDayTotal = selectedSlices.reduce((sum, sl) => sum + sl.trackedSliceMs, 0)
  const selectedDayCount = selectedSlices.length

  const inspectedFullMs = inspected ? elapsedMs(inspected.session, now) : 0
  const inspectedIsSplit = Boolean(inspected && (inspected.continuedFromPrev || inspected.continuesIntoNext))
  const inspectedDayLabel = inspected
    ? dayKey(new Date(inspected.dayStartMs)) === today.key
      ? 'today'
      : `on ${new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(inspected.dayStartMs))}`
    : ''

  return (
    <Panel title="Timeline" subtitle="Last 7 days · overnight sessions split at midnight">
      <div className="timeline-scale" aria-hidden>
        <span>12a</span>
        <span>6a</span>
        <span>12p</span>
        <span>6p</span>
        <span>12a</span>
      </div>

      <div className="timeline-days">
        {days.map((day) => {
          const daySlices = slicesByDay.get(day.key) ?? []
          const total = daySlices.reduce((sum, sl) => sum + sl.trackedSliceMs, 0)
          const isSelected = selectedDayKey === day.key
          const label = dayLabel(day.start, day.isToday)

          return (
            <div className="timeline-row" key={day.key}>
              <button
                type="button"
                className={isSelected ? 'timeline-day timeline-day-selected' : 'timeline-day'}
                aria-pressed={isSelected}
                onClick={() => setSelectedDayKey((prev) => (prev === day.key ? null : day.key))}
              >
                <strong>{label}</strong>
                <span>{total > 0 ? formatHuman(total) : '—'}</span>
              </button>
              <div
                className="timeline-track"
                role="group"
                aria-label={`${label}: ${daySlices.length} ${daySlices.length === 1 ? 'session' : 'sessions'}, ${formatHuman(total)} tracked`}
              >
                {daySlices.map((slice) => {
                  const s = slice.session
                  const isLinked = inspected?.session.id === s.id
                  const classes = ['timeline-block']
                  if (slice.continuedFromPrev) classes.push('timeline-block-cont-left')
                  if (slice.continuesIntoNext) classes.push('timeline-block-cont-right')
                  if (isLinked) classes.push('timeline-block-linked')

                  return (
                    <button
                      key={`${day.key}-${s.id}`}
                      type="button"
                      className={classes.join(' ')}
                      aria-label={
                        slice.continuedFromPrev || slice.continuesIntoNext
                          ? `${s.label}, ${s.category}, ${formatHuman(slice.trackedSliceMs)} on ${label} (${formatHuman(elapsedMs(s, now))} total)`
                          : `${s.label}, ${s.category}, ${formatHuman(slice.trackedSliceMs)}`
                      }
                      style={{
                        left: `${slice.leftPct}%`,
                        width: `${slice.widthPct}%`,
                        background: s.color ?? 'var(--label-tertiary)',
                      }}
                      onMouseEnter={() => setInspected(slice)}
                      onMouseLeave={() =>
                        setInspected((prev) =>
                          prev?.session.id === s.id && prev.dayStartMs === slice.dayStartMs ? null : prev,
                        )
                      }
                      onFocus={() => setInspected(slice)}
                      onBlur={() =>
                        setInspected((prev) =>
                          prev?.session.id === s.id && prev.dayStartMs === slice.dayStartMs ? null : prev,
                        )
                      }
                    />
                  )
                })}
                {day.isToday && (
                  <span
                    className="timeline-now-line"
                    style={{ left: `${nowPercent}%` }}
                    aria-hidden
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="timeline-footer">
        <div className="timeline-legend">
          <span>
            <i className="legend-dot" style={{ background: 'var(--primary)' }} aria-hidden />
            Saved timer
          </span>
          <span>
            <i className="legend-dot" style={{ background: 'var(--label-tertiary)' }} aria-hidden />
            Independent
          </span>
        </div>

        {inspected ? (
          <div className="timeline-inspect" role="status">
            <strong>{inspected.session.label}</strong>
            <span>{inspected.session.category}</span>
            <span>
              {formatTimeRange(
                inspected.session.startedAt,
                new Date(sessionEndMs(inspected.session, now)).toISOString(),
              )}
            </span>
            <strong>
              {inspectedIsSplit
                ? `${formatHuman(inspected.trackedSliceMs)} ${inspectedDayLabel} · ${formatHuman(inspectedFullMs)} total`
                : formatHuman(inspectedFullMs)}
            </strong>
          </div>
        ) : selectedDayKey ? (
          <div className="timeline-inspect" role="status">
            <strong>{selectedDayCount} {selectedDayCount === 1 ? 'session' : 'sessions'}</strong>
            <span>{formatHuman(selectedDayTotal)} total</span>
          </div>
        ) : (
          <span className="panel-note" style={{ margin: 0 }}>
            Hover or focus a block to inspect details.
          </span>
        )}
      </div>
    </Panel>
  )
}
