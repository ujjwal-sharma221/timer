import { Link } from '@tanstack/react-router'
import { ArrowLeft, Compass } from 'lucide-react'

export function NotFound() {
  return (
    <div className="not-found-inline" role="status" aria-labelledby="not-found-title">
      <div className="not-found-card">
        <span className="not-found-icon" aria-hidden="true">
          <Compass size={24} strokeWidth={1.8} />
        </span>
        <p className="eyebrow">404</p>
        <h1 id="not-found-title">Page not found</h1>
        <p className="not-found-copy">
          That route does not exist. Head back to your timer to keep tracking.
        </p>
        <Link to="/" className="button button-primary">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to timer
        </Link>
      </div>
    </div>
  )
}
