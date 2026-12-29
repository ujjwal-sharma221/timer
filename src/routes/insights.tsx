import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { TimelinePanel } from '~/components/TimelinePanel'
import { Panel } from '~/components/ui'
import { useTimer } from '~/lib/timer-context'
import { formatHuman } from '~/lib/time'

export const Route = createFileRoute('/insights')({
  component: InsightsPage,
})

function InsightsPage() {
  const { data, now, goalHours, setGoalHours } = useTimer()
  const [editingGoal, setEditingGoal] = useState(false)
  const [goalDraft, setGoalDraft] = useState(String(goalHours))

  const saveGoal = () => {
    const parsed = Number(goalDraft)
    if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 16) {
      setGoalHours(parsed)
    } else {
      setGoalDraft(String(goalHours))
    }
    setEditingGoal(false)
  }

  const todayGoalMs = goalHours * 3_600_000
  const maxPeriod = Math.max(data.stats.week.totalMs, data.stats.month.totalMs, 1)
  const monthTotal = Math.max(data.stats.month.totalMs, 1)

  const periods = [
    {
      name: 'Today',
      value: data.stats.today,
      ratio: Math.min(1, data.stats.today.totalMs / todayGoalMs),
      meta: `${Math.round(Math.min(100, (data.stats.today.totalMs / todayGoalMs) * 100))}% of ${goalHours}h goal`,
      editableGoal: true,
    },
    {
      name: 'This week',
      value: data.stats.week,
      ratio: data.stats.week.totalMs / maxPeriod,
      meta: data.stats.week.sessions
        ? `${data.stats.week.sessions} ${data.stats.week.sessions === 1 ? 'session' : 'sessions'} · avg ${formatHuman(data.stats.week.averageMs)}`
        : '0 sessions',
      editableGoal: false,
    },
    {
      name: 'This month',
      value: data.stats.month,
      ratio: data.stats.month.totalMs / maxPeriod,
      meta: data.stats.month.sessions
        ? `${data.stats.month.sessions} ${data.stats.month.sessions === 1 ? 'session' : 'sessions'} · avg ${formatHuman(data.stats.month.averageMs)}`
        : '0 sessions',
      editableGoal: false,
    },
  ]

  const presetMax = Math.max(...data.presetStats.map((x) => x.totalMs), 1)
  const categoryMax = Math.max(...data.categories.map((c) => c.totalMs), 1)

  return (
    <div className="subpage">
      <header className="page-header">
        <div>
          <h1 className="page-title">Insights</h1>
          <p className="page-subtitle">
            Live totals and trends. Sessions crossing midnight are split accurately across days.
          </p>
        </div>
      </header>

      <div className="insights-period-grid">
        {periods.map((period) => (
          <article className="panel insights-kpi" key={period.name}>
            <div className="period-label-row">
              <span>{period.name}</span>
              {period.editableGoal && (
                editingGoal ? (
                  <form
                    className="goal-form"
                    onSubmit={(e) => {
                      e.preventDefault()
                      saveGoal()
                    }}
                  >
                    <input
                      type="number"
                      min={0.5}
                      max={16}
                      step={0.5}
                      autoFocus
                      aria-label="Daily goal hours"
                      value={goalDraft}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      onBlur={saveGoal}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setGoalDraft(String(goalHours))
                          setEditingGoal(false)
                        }
                      }}
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    className="goal-edit-btn"
                    title="Change daily goal"
                    onClick={() => {
                      setGoalDraft(String(goalHours))
                      setEditingGoal(true)
                    }}
                  >
                    Goal: {goalHours}h
                  </button>
                )
              )}
            </div>
            <strong>{formatHuman(period.value.totalMs)}</strong>
            <small>{period.meta}</small>
            <div className="bar" aria-hidden>
              <i style={{ width: period.value.totalMs > 0 ? `${Math.max(4, period.ratio * 100)}%` : '0%' }} />
            </div>
          </article>
        ))}
      </div>

      <TimelinePanel sessions={data.timeline} now={now} />

      <div className="breakdown-grid">
        <Panel title="By timer" subtitle="This month">
          {data.presetStats.length === 0 ? (
            <div className="empty-box">
              <strong>No tracked time yet</strong>
              <p>Complete a session and it will break down by timer here.</p>
            </div>
          ) : (
            <div className="breakdown-list">
              {data.presetStats.map((item) => {
                const pct = Math.round((item.totalMs / monthTotal) * 100)
                return (
                  <div className="stat-row-wide" key={item.presetId ?? 'independent'}>
                    <span className="stat-row-name">
                      <i style={{ background: item.color ?? 'var(--label-tertiary)' }} aria-hidden />
                      {item.name}
                    </span>
                    <div className="bar" aria-hidden>
                      <i
                        style={{
                          width: `${Math.max(4, (item.totalMs / presetMax) * 100)}%`,
                          background: item.color ?? 'var(--label-tertiary)',
                        }}
                      />
                    </div>
                    <span className="stat-row-pct">{pct}%</span>
                    <strong>{formatHuman(item.totalMs)}</strong>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>

        <Panel title="By category" subtitle="This month">
          {data.categories.length === 0 ? (
            <div className="empty-box">
              <strong>No categories yet</strong>
              <p>Finish a session and its category will appear here.</p>
            </div>
          ) : (
            <div className="breakdown-list">
              {data.categories.map((item) => {
                const pct = Math.round((item.totalMs / monthTotal) * 100)
                return (
                  <div className="stat-row-wide" key={item.category}>
                    <span className="stat-row-name">{item.category}</span>
                    <div className="bar" aria-hidden>
                      <i style={{ width: `${Math.max(4, (item.totalMs / categoryMax) * 100)}%` }} />
                    </div>
                    <span className="stat-row-pct">{pct}%</span>
                    <strong>{formatHuman(item.totalMs)}</strong>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
