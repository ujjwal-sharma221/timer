import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Bookmark, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { Button, ConfirmButton } from '~/components/ui'
import { useTimer } from '~/lib/timer-context'
import { formatDateTime, formatHuman } from '~/lib/time'
import { CATEGORIES, PRESET_COLORS, type TimerPreset } from '~/lib/types'

export const Route = createFileRoute('/timers')({
  component: TimersPage,
})

function TimersPage() {
  const { data, hydrated, busy, mode, focusMinutes, runAction } = useTimer()
  const navigate = useNavigate()

  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>('Deep work')
  const [color, setColor] = useState<string>(PRESET_COLORS[0])

  const monthById = new Map(
    data.presetStats.filter((s) => s.presetId).map((s) => [s.presetId as string, s]),
  )

  const lastUsedById = new Map<string, string>()
  for (const s of data.recent) {
    if (s.presetId && !lastUsedById.has(s.presetId)) {
      lastUsedById.set(s.presetId, s.startedAt)
    }
  }

  const focusTargetMs = mode === 'focus' ? focusMinutes * 60_000 : null

  const openCreate = () => {
    setEditingId(null)
    setName('')
    setCategory('Deep work')
    setColor(PRESET_COLORS[data.presets.length % PRESET_COLORS.length])
    setCreating(true)
  }

  const openEdit = (preset: TimerPreset) => {
    setCreating(false)
    setEditingId(preset.id)
    setName(preset.name)
    setCategory(preset.category)
    setColor(preset.color)
  }

  const closeForm = () => {
    setCreating(false)
    setEditingId(null)
    setName('')
  }

  const handleStart = async (preset: TimerPreset) => {
    const ok = await runAction({
      type: 'start',
      label: preset.name,
      category: preset.category,
      presetId: preset.id,
      targetMs: focusTargetMs,
    })
    if (ok) void navigate({ to: '/' })
  }

  return (
    <div className="subpage">
      <header className="page-header">
        <div>
          <h1 className="page-title">Saved timers</h1>
          <p className="page-subtitle">
            Reusable activities with their own colour. Start one and it jumps straight to the dial.
          </p>
        </div>
        {data.presets.length > 0 && !creating && (
          <Button variant="primary" onClick={openCreate}>
            <Plus size={16} aria-hidden />
            New timer
          </Button>
        )}
      </header>

      {data.active && (
        <div className="inline-note-bar" role="status">
          <span>
            <strong>{data.active.label}</strong> is currently active. Stop it before starting a different saved timer.
          </span>
        </div>
      )}

      {creating && (
        <section className="panel form-panel" aria-label="Create saved timer">
          <h2 className="form-panel-title">New saved timer</h2>
          <form
            className="preset-form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              void runAction({ type: 'createPreset', name: name.trim(), category, color }).then((ok) => {
                if (ok) closeForm()
              })
            }}
          >
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="new-preset-name">Name</label>
                <input
                  id="new-preset-name"
                  value={name}
                  maxLength={60}
                  autoFocus
                  autoComplete="off"
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Deep work"
                />
              </div>
              <div className="field">
                <label htmlFor="new-preset-cat">Category</label>
                <select
                  id="new-preset-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <fieldset className="field">
              <legend>Colour</legend>
              <div className="swatch-row" role="radiogroup" aria-label="Colour">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={`Colour ${c}`}
                    className={color === c ? 'swatch swatch-selected' : 'swatch'}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </fieldset>
            <div className="form-actions">
              <Button variant="ghost" onClick={closeForm}>Cancel</Button>
              <Button variant="primary" type="submit" disabled={busy || !name.trim()}>
                Save timer
              </Button>
            </div>
          </form>
        </section>
      )}

      {data.presets.length === 0 && !creating ? (
        <section className="empty-hero">
          <span className="empty-hero-icon" aria-hidden>
            <Bookmark size={22} strokeWidth={1.8} />
          </span>
          <h2>No saved timers yet</h2>
          <p>
            Create reusable timers for the things you track regularly so every session stays colour-coded and grouped automatically.
          </p>
          <Button variant="primary" onClick={openCreate}>
            <Plus size={16} aria-hidden />
            Create your first timer
          </Button>
        </section>
      ) : (
        <div className="preset-cards-grid">
          {data.presets.map((preset) => {
            const stat = monthById.get(preset.id)
            const lastUsed = lastUsedById.get(preset.id)
            const isEditing = editingId === preset.id

            if (isEditing) {
              return (
                <article className="panel preset-card" key={preset.id}>
                  <form
                    className="preset-form-grid"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!name.trim()) return
                      void runAction({ type: 'updatePreset', id: preset.id, name: name.trim(), category, color }).then((ok) => {
                        if (ok) closeForm()
                      })
                    }}
                  >
                    <div className="field">
                      <label htmlFor={`edit-preset-name-${preset.id}`}>Name</label>
                      <input
                        id={`edit-preset-name-${preset.id}`}
                        value={name}
                        maxLength={60}
                        autoFocus
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`edit-preset-cat-${preset.id}`}>Category</label>
                      <select
                        id={`edit-preset-cat-${preset.id}`}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <fieldset className="field">
                      <legend>Colour</legend>
                      <div className="swatch-row" role="radiogroup" aria-label="Colour">
                        {PRESET_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={color === c}
                            aria-label={`Colour ${c}`}
                            className={color === c ? 'swatch swatch-selected' : 'swatch'}
                            style={{ background: c }}
                            onClick={() => setColor(c)}
                          />
                        ))}
                      </div>
                    </fieldset>
                    <div className="form-actions">
                      <Button variant="ghost" className="small-button" onClick={closeForm}>
                        Cancel
                      </Button>
                      <Button variant="primary" className="small-button" type="submit" disabled={busy || !name.trim()}>
                        Save
                      </Button>
                    </div>
                  </form>
                </article>
              )
            }

            return (
              <article className="panel preset-card" key={preset.id}>
                <div className="preset-card-top">
                  <div className="preset-card-title">
                    <span className="preset-swatch-lg" style={{ background: preset.color }} aria-hidden />
                    <div>
                      <h2>{preset.name}</h2>
                      <span className="preset-card-cat">{preset.category}</span>
                    </div>
                  </div>
                  <div className="session-row-actions">
                    <Button
                      variant="ghost"
                      className="icon-button-sm session-action-btn"
                      disabled={busy}
                      aria-label={`Edit ${preset.name}`}
                      title={`Edit ${preset.name}`}
                      onClick={() => openEdit(preset)}
                    >
                      <Pencil size={14} aria-hidden />
                    </Button>
                    <ConfirmButton
                      label={`Delete ${preset.name}`}
                      confirmLabel="Delete"
                      className="icon-button-sm session-action-btn session-delete-btn"
                      disabled={busy}
                      icon={<Trash2 size={14} aria-hidden />}
                      onConfirm={() => void runAction({ type: 'deletePreset', id: preset.id })}
                    />
                  </div>
                </div>

                <div className="preset-card-stats">
                  <div>
                    <strong>{formatHuman(stat?.totalMs ?? 0)}</strong>
                    <span>This month</span>
                  </div>
                  <div>
                    <strong>{stat?.sessions ?? 0}</strong>
                    <span>{stat?.sessions === 1 ? 'Session' : 'Sessions'}</span>
                  </div>
                </div>

                <div className="preset-card-footer">
                  <span className="preset-last-used">
                    {hydrated && lastUsed ? `Last ${formatDateTime(lastUsed)}` : lastUsed ? 'Recently used' : 'Not used yet'}
                  </span>
                  <Button
                    className="small-button"
                    disabled={busy || Boolean(data.active)}
                    onClick={() => void handleStart(preset)}
                  >
                    <Play size={12} fill="currentColor" aria-hidden />
                    {mode === 'focus' ? `Start ${focusMinutes}m` : 'Start'}
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
