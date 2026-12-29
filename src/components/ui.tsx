import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, Check, Moon, Sun, Volume2, VolumeX, X } from 'lucide-react'

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
}) {
  return <button type="button" className={`button button-${variant} ${className}`.trim()} {...props} />
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`panel ${className}`.trim()} aria-label={title}>
      <div className="panel-heading">
        <div className="panel-heading-copy">
          <h2>{title}</h2>
          {subtitle && <p className="panel-subtitle">{subtitle}</p>}
        </div>
        {action && <div className="panel-heading-action">{action}</div>}
      </div>
      {children}
    </section>
  )
}

export function ThemeToggle({ theme, onToggle }: { theme: 'light' | 'dark'; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      className="icon-button theme-toggle"
      onClick={onToggle}
      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} appearance`}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} appearance`}
    >
      <Sun className="theme-icon-sun" size={18} strokeWidth={1.85} aria-hidden />
      <Moon className="theme-icon-moon" size={18} strokeWidth={1.85} aria-hidden />
    </Button>
  )
}

export function SoundToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      className="icon-button"
      onClick={onToggle}
      aria-pressed={enabled}
      title={enabled ? 'Mute completion chime' : 'Enable completion chime'}
      aria-label={enabled ? 'Mute completion chime' : 'Enable completion chime'}
    >
      {enabled ? <Volume2 size={18} strokeWidth={1.85} aria-hidden /> : <VolumeX size={18} strokeWidth={1.85} aria-hidden />}
    </Button>
  )
}

export function StatusPill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'live' | 'paused' | 'done'
}) {
  return (
    <span className={`status-pill status-${tone}`}>
      <span className="status-dot" aria-hidden />
      {children}
    </span>
  )
}

export function ConfirmButton({
  label,
  confirmLabel = 'Confirm',
  icon,
  disabled,
  className = '',
  variant = 'ghost',
  onConfirm,
}: {
  label: string
  confirmLabel?: string
  icon: ReactNode
  disabled?: boolean
  className?: string
  variant?: 'ghost' | 'secondary'
  onConfirm: () => void
}) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), 3200)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArmed(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [armed])

  if (armed) {
    return (
      <span className="confirm-inline">
        <button
          type="button"
          className="button button-danger small-button"
          disabled={disabled}
          onClick={() => {
            setArmed(false)
            onConfirm()
          }}
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          className="button button-ghost icon-button-sm"
          aria-label="Cancel"
          onClick={() => setArmed(false)}
        >
          <X size={14} aria-hidden />
        </button>
      </span>
    )
  }

  return (
    <Button
      variant={variant}
      className={className}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={() => setArmed(true)}
    >
      {icon}
    </Button>
  )
}

export type ToastMessage = {
  id: number
  tone: 'success' | 'error' | 'info'
  text: string
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null
  onDismiss: () => void
}) {
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    if (!toast || hovered) return
    let remaining = toast.tone === 'error' ? 5000 : 3000
    let start = Date.now()
    let timeout = window.setTimeout(onDismiss, remaining)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        remaining -= Date.now() - start
        window.clearTimeout(timeout)
      } else {
        start = Date.now()
        timeout = window.setTimeout(onDismiss, Math.max(400, remaining))
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [toast, hovered, onDismiss])

  return (
    <div
      className="toast-region"
      aria-live={toast?.tone === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      {toast && (
        <div
          key={toast.id}
          className={`toast toast-${toast.tone}`}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <span className="toast-icon" aria-hidden>
            {toast.tone === 'error' ? <AlertCircle size={15} /> : <Check size={15} />}
          </span>
          <span className="toast-text">{toast.text}</span>
          <button
            type="button"
            className="toast-close"
            onClick={onDismiss}
            aria-label="Dismiss notification"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}
