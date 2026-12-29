import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Download, List, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Button, ConfirmButton } from '~/components/ui'
import { useTimer } from '~/lib/timer-context'
import {
  elapsedMs,
  formatDuration,
  formatHuman,
  formatSessionWhen,
  sessionsToCsv,
  toLocalDateTimeInput,
} from '~/lib/time'
import { CATEGORIES, type TimerSession } from '~/lib/types'

export const Route = createFileRoute('/sessions')({
  component: SessionsPage,
})

function localDayHeading(iso: string, now: number) {
  const date = new Date(iso)
  const today = new Date(now)
  const yesterday = new Date(now)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

function localDayId(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function SessionsPage() {
  const { data, now, hydrated, busy, runAction } = useTimer()

  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [presetFilter, setPresetFilter] = useState('ALL')
  const [logging, setLogging] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editCategory, setEditCategory] = useState<string>('Deep work')

  const [logLabel, setLogLabel] = useState('')
  const [logCategory, setLogCategory] = useState<string>('Deep work')
  const [logMinutes, setLogMinutes] = useState('30')
  const [logStart, setLogStart] = useState(() => toLocalDateTimeInput(new Date(Date.now() - 30 * 60_000)))
  const [logPresetId, setLogPresetId] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.recent.filter((s) => {
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false
      if (presetFilter === 'INDEPENDENT' && s.presetId !== null) return false
      if (presetFilter !== 'ALL' && presetFilter !== 'INDEPENDENT' && s.presetId !== presetFilter) return false
      if (!q) return true
      return s.label.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    })
  }, [data.recent, query, categoryFilter, presetFilter])

  const filteredTotalMs = useMemo(
    () => filtered.reduce((sum, s) => sum + elapsedMs(s), 0),
    [filtered],
  )

  const groups = useMemo(() => {
    if (!hydrated) return []
    const map = new Map<string, { label: string; sessions: TimerSession[]; totalMs: number }>()
    for (const s of filtered) {
      const id = localDayId(s.startedAt)
      const existing = map.get(id)
      const ms = elapsedMs(s)
      if (existing) {
        existing.sessions.push(s)
        existing.totalMs += ms
      } else {
        map.set(id, {
          label: hydrated ? localDayHeading(s.startedAt, now) : '',
          sessions: [s],
          totalMs: ms,
        })
      }
    }
    return [...map.entries()].map(([id, group]) => ({ id, ...group }))
  }, [filtered, now, hydrated])

  const handleExport = () => {
    const csv = sessionsToCsv(filtered)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `timer-sessions-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="subpage">
      <header className="page-header">
        <div>
          <h1 className="page-title">Sessions</h1>
          <p className="page-subtitle">
            {filtered.length > 0
              ? `${filtered.length} ${filtered.length === 1 ? 'session' : 'sessions'} · ${formatHuman(filteredTotalMs)} total`
              : 'Browse, edit, log, or export your completed work.'}
          </p>
        </div>
        <div className="page-header-actions">
          {data.recent.length > 0 && (
            <Button variant="secondary" onClick={handleExport}>
              <Download size={15} aria-hidden />
              Export CSV
            </Button>
          )}
          {data.recent.length > 0 && (
            <Button
              variant="primary"
              aria-expanded={logging}
              onClick={() => {
                setLogging((v) => !v)
                setLogStart(toLocalDateTimeInput(new Date(Date.now() - 30 * 60_000)))
              }}
            >
              <Plus size={16} aria-hidden />
              Log session
            </Button>
          )}
        </div>
      </header>

      {logging && (
        <section className="panel form-panel" aria-label="Log completed session">
          <h2 className="form-panel-title">Log a completed session</h2>
          <form
            className="preset-form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const mins = Number(logMinutes)
              if (!logLabel.trim() || !Number.isFinite(mins) || mins < 1) return
              const startIso = new Date(logStart).toISOString()
              void runAction({
                type: 'logSession',
                label: logLabel.trim(),
                category: logCategory,
                durationMs: Math.round(mins * 60_000),
                startedAt: startIso,
                presetId: logPresetId || null,
              }).then((ok) => {
                if (ok) {
                  setLogLabel('')
                  setLogMinutes('30')
                  setLogPresetId('')
                  setLogging(false)
                }
              })
            }}
          >
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="log-label">Session label</label>
                <input
                  id="log-label"
                  value={logLabel}
                  maxLength={120}
                  autoFocus
                  placeholder="What did you work on?"
                  onChange={(e) => setLogLabel(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="log-category">Category</label>
                <select
                  id="log-category"
                  value={logCategory}
                  onChange={(e) => setLogCategory(e.target.value)}
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="log-duration">Duration (minutes)</label>
                <input
                  id="log-duration"
                  type="number"
                  min={1}
                  max={720}
                  inputMode="numeric"
                  value={logMinutes}
                  onChange={(e) => setLogMinutes(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="log-start">Started at</label>
                <input
                  id="log-start"
                  type="datetime-local"
                  value={logStart}
                  onChange={(e) => setLogStart(e.target.value)}
                />
              </div>
            </div>
            {data.presets.length > 0 && (
              <div className="field">
                <label htmlFor="log-preset">Saved timer (optional)</label>
                <select
                  id="log-preset"
                  value={logPresetId}
                  onChange={(e) => {
                    const id = e.target.value
                    setLogPresetId(id)
                    const p = data.presets.find((x) => x.id === id)
                    if (p) {
                      setLogLabel((prev) => prev || p.name)
                      setLogCategory(p.category)
                    }
                  }}
                >
                  <option value="">Independent</option>
                  {data.presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            )}
            <div className="form-actions">
              <Button variant="ghost" onClick={() => setLogging(false)}>Cancel</Button>
              <Button variant="primary" type="submit" disabled={busy || !logLabel.trim()}>
                Save session
              </Button>
            </div>
          </form>
        </section>
      )}

      {data.recent.length > 0 && (
        <div className="sessions-toolbar sessions-toolbar-page">
          <div className="search-wrap">
            <Search size={14} aria-hidden />
            <input
              type="search"
              className="search-input"
              placeholder="Search sessions…"
              aria-label="Search sessions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="filter-select"
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {data.presets.length > 0 && (
            <select
              className="filter-select"
              aria-label="Filter by saved timer"
              value={presetFilter}
              onChange={(e) => setPresetFilter(e.target.value)}
            >
              <option value="ALL">All timers</option>
              <option value="INDEPENDENT">Independent</option>
              {data.presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>
      )}

      {data.recent.length === 0 && !logging ? (
        <section className="empty-hero">
          <span className="empty-hero-icon" aria-hidden>
            <List size={22} strokeWidth={1.8} />
          </span>
          <h2>No sessions yet</h2>
          <p>
            Finish a timer session or log completed work manually to build your history.
          </p>
          <Button variant="primary" onClick={() => setLogging(true)}>
            <Plus size={16} aria-hidden />
            Log your first session
          </Button>
        </section>
      ) : filtered.length === 0 && data.recent.length > 0 ? (
        <section className="panel">
          <div className="empty-box">
            <strong>No matching sessions</strong>
            <p>Try clearing your search or choosing different filters.</p>
          </div>
        </section>
      ) : (
        <div className="session-groups">
          {groups.map((group) => (
            <section className="panel session-group-panel" key={group.id} aria-label={group.label}>
              <div className="session-group-head">
                <h2>{group.label}</h2>
                <span>{formatHuman(group.totalMs)}</span>
              </div>
              <ul className="session-list">
                {group.sessions.map((session) => {
                  const isEditing = editingId === session.id
                  if (isEditing) {
                    return (
                      <li className="session-item" key={session.id}>
                        <form
                          className="session-edit-form"
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (!editLabel.trim()) return
                            void runAction({
                              type: 'updateSession',
                              id: session.id,
                              label: editLabel.trim(),
                              category: editCategory,
                            }).then((ok) => {
                              if (ok) setEditingId(null)
                            })
                          }}
                        >
                          <input
                            value={editLabel}
                            maxLength={120}
                            autoFocus
                            aria-label="Session label"
                            onChange={(e) => setEditLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                          />
                          <select
                            value={editCategory}
                            aria-label="Session category"
                            onChange={(e) => setEditCategory(e.target.value)}
                          >
                            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <Button variant="ghost" className="small-button" onClick={() => setEditingId(null)}>
                              Cancel
                            </Button>
                            <Button variant="primary" className="small-button" type="submit" disabled={busy || !editLabel.trim()}>
                              Save
                            </Button>
                          </div>
                        </form>
                      </li>
                    )
                  }

                  return (
                    <li className="session-item" key={session.id}>
                      <div className="session-copy">
                        <strong>
                          <span
                            className="preset-dot preset-dot-inline"
                            style={{ background: session.color ?? 'var(--label-tertiary)' }}
                            aria-hidden
                          />
                          {session.label}
                        </strong>
                        <span>
                          {session.category}
                          {session.presetId ? ' · Saved timer' : session.targetMs ? ' · Focus' : ' · Independent'}
                          {hydrated ? ` · ${formatSessionWhen(session, now)}` : ''}
                        </span>
                      </div>
                      <time className="session-duration">{formatDuration(elapsedMs(session))}</time>
                      <div className="session-row-actions">
                        <Button
                          variant="ghost"
                          className="icon-button-sm session-action-btn"
                          disabled={busy}
                          aria-label={`Edit ${session.label}`}
                          title={`Edit ${session.label}`}
                          onClick={() => {
                            setEditingId(session.id)
                            setEditLabel(session.label)
                            setEditCategory(session.category)
                          }}
                        >
                          <Pencil size={14} aria-hidden />
                        </Button>
                        <ConfirmButton
                          label={`Delete ${session.label}`}
                          confirmLabel="Delete"
                          className="icon-button-sm session-action-btn session-delete-btn"
                          disabled={busy}
                          icon={<Trash2 size={14} aria-hidden />}
                          onConfirm={() => void runAction({ type: 'delete', id: session.id })}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
