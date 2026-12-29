import type { ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute, type ErrorComponentProps } from '@tanstack/react-router'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { AppShell } from '~/components/AppShell'
import { NotFound } from '~/components/NotFound'
import { TimerProvider } from '~/lib/timer-context'
import { getDashboardFn } from '~/server/timer.functions'
import appCss from '~/styles.css?url'

const FAVICON_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="18" fill="#3d3c4f"/>
    <circle cx="32" cy="34" r="16" fill="none" stroke="#f8f7fa" stroke-width="4"/>
    <path d="M32 25v9l6 4" fill="none" stroke="#a995c9" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="26" y="10" width="12" height="4" rx="2" fill="#f8f7fa"/>
  </svg>`,
)

function RootError({ error, reset }: ErrorComponentProps) {
  return (
    <main className="not-found-shell" aria-labelledby="error-title">
      <div className="not-found-card">
        <span className="not-found-icon not-found-icon-danger" aria-hidden="true">
          <AlertCircle size={24} strokeWidth={1.8} />
        </span>
        <p className="eyebrow">Error</p>
        <h1 id="error-title">Something went wrong</h1>
        <p className="not-found-copy">
          {error instanceof Error ? error.message : 'An unexpected error interrupted loading the timer.'}
        </p>
        <button type="button" className="button button-primary" onClick={() => reset()}>
          <RotateCcw size={16} aria-hidden="true" />
          Try again
        </button>
      </div>
    </main>
  )
}

export const Route = createRootRoute({
  loader: () => getDashboardFn({ data: { timeZone: 'UTC' } }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' },
      { title: 'Timer — calm focus tracking' },
      { name: 'description', content: 'A calm stopwatch and focus timer with live sync, saved timers, insights, and session history.' },
      { name: 'color-scheme', content: 'light dark' },
      { name: 'theme-color', content: '#f8f7fa', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#1a1823', media: '(prefers-color-scheme: dark)' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: `data:image/svg+xml,${FAVICON_SVG}` },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&family=Geist:wght@400;500;600;700&family=Lora:ital,wght@0,400..700;1,400..700&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
})

function RootComponent() {
  const initialData = Route.useLoaderData()
  return (
    <RootDocument>
      <TimerProvider initialData={initialData}>
        <AppShell>
          <Outlet />
        </AppShell>
      </TimerProvider>
    </RootDocument>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            var saved = localStorage.getItem('timer-theme');
            var theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
            document.documentElement.dataset.theme = theme;
            document.documentElement.classList.toggle('dark', theme === 'dark');
            var color = theme === 'dark' ? '#1a1823' : '#f8f7fa';
            document.querySelectorAll('meta[name="theme-color"]').forEach(function (el) {
              el.setAttribute('content', color);
            });
          } catch (_) {}
        ` }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
