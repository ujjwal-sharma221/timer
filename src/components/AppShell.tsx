import type { ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { BarChart3, Bookmark, Clock, List, Radio } from 'lucide-react'
import { useTimer } from '~/lib/timer-context'
import { elapsedMs, formatClock, formatDialTime, isCountdownComplete, remainingMs } from '~/lib/time'
import { SoundToggle, StatusPill, ThemeToggle, Toast } from './ui'

const NAV_ITEMS = [
  { to: '/', label: 'Timer', icon: Clock },
  { to: '/timers', label: 'Timers', icon: Bookmark },
  { to: '/insights', label: 'Insights', icon: BarChart3 },
  { to: '/sessions', label: 'Sessions', icon: List },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const {
    data,
    now,
    hydrated,
    connected,
    theme,
    soundEnabled,
    toast,
    toggleTheme,
    toggleSound,
    dismissToast,
  } = useTimer()

  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const active = data.active
  const showMiniTimer = Boolean(active && pathname !== '/')
  const clockLabel = hydrated ? formatClock(new Date(now)) : null

  const remaining = active ? remainingMs(active, now) : null
  const miniDisplay = active
    ? formatDialTime(remaining !== null ? remaining : elapsedMs(active, now))
    : ''
  const miniDone = active ? isCountdownComplete(active, now) : false

  const isActivePath = (to: string) => {
    if (to === '/') return pathname === '/'
    return pathname === to || pathname.startsWith(`${to}/`)
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>

      <header className="app-header">
        <Link to="/" className="brand" aria-label="Timer home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="13" r="7.5" stroke="var(--bg)" strokeWidth="2.1" />
              <path
                d="M12 9v4l2.8 1.8"
                stroke="var(--primary)"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M9.5 3h5" stroke="var(--bg)" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
          </span>
          <span className="brand-name">Timer</span>
        </Link>

        <nav className="desktop-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={isActivePath(to) ? 'nav-link nav-link-active' : 'nav-link'}
              aria-current={isActivePath(to) ? 'page' : undefined}
            >
              <Icon size={15} strokeWidth={2} aria-hidden />
              {label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          {showMiniTimer && active ? (
            <Link
              to="/"
              className={`mini-timer-pill ${miniDone ? 'mini-timer-done' : active.status === 'paused' ? 'mini-timer-paused' : ''}`}
              title={`Return to active timer: ${active.label}`}
            >
              <span
                className="mini-timer-dot"
                style={active.color && !miniDone && active.status === 'running' ? { background: active.color } : undefined}
                aria-hidden
              />
              <time>{miniDisplay}</time>
              <span className="mini-timer-label">{active.label}</span>
            </Link>
          ) : (
            <div
              className="clock-pill"
              aria-label={clockLabel ? `Current time ${clockLabel}` : 'Current time'}
            >
              <span className={connected ? 'clock-dot' : 'clock-dot clock-dot-off'} aria-hidden />
              <time>{clockLabel ?? '--:--'}</time>
            </div>
          )}
          <SoundToggle enabled={soundEnabled} onToggle={toggleSound} />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <main id="main" className="page-main">
        {children}
      </main>

      <footer className="app-footer">
        <span className="footer-left">
          <Radio size={14} aria-hidden />
          {connected ? 'Live sync active' : 'Reconnecting live sync…'}
        </span>
        <span className="footer-right">
          {data.mode === 'memory' && (
            <span className="footer-hint">Add DATABASE_URL to .env.local to persist</span>
          )}
          <StatusPill tone={data.mode === 'database' ? 'live' : 'neutral'}>
            {data.mode === 'database' ? 'Postgres' : 'In-memory'}
          </StatusPill>
        </span>
      </footer>

      <nav className="mobile-tab-bar" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={isActivePath(to) ? 'mobile-tab mobile-tab-active' : 'mobile-tab'}
            aria-current={isActivePath(to) ? 'page' : undefined}
          >
            <Icon size={20} strokeWidth={isActivePath(to) ? 2.2 : 1.85} aria-hidden />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}
