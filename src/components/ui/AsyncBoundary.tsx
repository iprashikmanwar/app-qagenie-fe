/** Renders loading / error / empty / data states for an async fetch in one place. */
import { Fragment, type ReactNode } from 'react'
import type { AsyncState } from '@/hooks/useAsync'

// Props for AsyncBoundary; T is the shape of the fetched data.
interface AsyncBoundaryProps<T> {
  state: AsyncState<T>
  children: (data: T) => ReactNode
  /** treat this as "empty" and show the empty state instead of children */
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  loadingLabel?: string
  /** minimum height for the centred states */
  minHeight?: number | string
  /**
   * Empty-shaped value used to keep the full screen shell on screen while the
   * backend is unreachable (or still loading). When provided, the boundary never
   * blanks the page — it renders `children(fallback)` preceded by a thin inline
   * banner, so all static layout and client-side functionality stay usable. Data
   * regions inside `children` simply render their own empty states. Once real data
   * arrives, the subtree is remounted (via key) so component state re-seeds from it.
   */
  fallback?: T
}

// Wrap any data-driven view: pass the async state, render data via the children callback.
export function AsyncBoundary<T>({
  state,
  children,
  isEmpty,
  empty,
  loadingLabel = 'Loading…',
  minHeight = 220,
  fallback,
}: AsyncBoundaryProps<T>) {
  const { data, loading, error, errorStatus, reload } = state
  const hasFallback = fallback !== undefined

  // Real data present → render it. (When a fallback shell is in use we ignore the
  // `isEmpty` short-circuit so the shell, not a blank state, stays on screen.)
  if (data !== null) {
    if (isEmpty?.(data) && !hasFallback) {
      return (
        <>
          {empty ?? (
            <div className="empty-state" style={{ minHeight }}>
              <div className="empty-icon">∅</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>Nothing here yet</div>
            </div>
          )}
        </>
      )
    }
    return <Fragment key="live">{children(data)}</Fragment>
  }

  // No data yet, but we have an empty-shaped shell → render it with a status banner
  // instead of replacing the whole screen.
  if (hasFallback) {
    return (
      <Fragment key="fallback">
        {loading ? (
          <ShellBanner tone="info">
            <Spinner size={13} /> Connecting to the QAGenie backend…
          </ShellBanner>
        ) : error ? (
          <ShellBanner tone="warn" onRetry={reload}>
            {errorStatus === 0
              ? 'Backend not connected — showing an empty workspace. Start the Spring Boot backend (app-qagenie) and set VITE_API_BASE_URL to load live data. Every control below still works.'
              : `Couldn't load data — ${error}`}
          </ShellBanner>
        ) : null}
        {children(fallback)}
      </Fragment>
    )
  }

  // No fallback shell → legacy full-screen states.
  if (loading) {
    return (
      <div className="empty-state" style={{ minHeight }}>
        <Spinner />
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{loadingLabel}</div>
      </div>
    )
  }

  if (error) {
    const backendDown = errorStatus === 0
    return (
      <div className="empty-state" style={{ minHeight }}>
        <div className="empty-icon">{backendDown ? '🔌' : '⚠️'}</div>
        <div style={{ fontSize: 13, fontWeight: 'bold', color: 'var(--text-2)' }}>
          {backendDown ? 'Backend not connected' : 'Failed to load'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)', maxWidth: 320, lineHeight: 1.6 }}>
          {backendDown
            ? 'Could not reach the QAGenie API. Start the Spring Boot backend (app-qagenie) and set VITE_API_BASE_URL.'
            : error}
        </div>
        <button className="btn btn-ghost btn-sm" onClick={reload}>
          ↻ Retry
        </button>
      </div>
    )
  }

  return null
}

// Thin inline status banner shown above fallback content (connecting / backend-down).
function ShellBanner({
  tone,
  children,
  onRetry,
}: {
  tone: 'info' | 'warn'
  children: ReactNode
  onRetry?: () => void
}) {
  const warn = tone === 'warn'
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 12px',
        marginBottom: 14,
        borderRadius: 8,
        fontSize: 11,
        lineHeight: 1.6,
        color: 'var(--text-dim)',
        background: warn ? 'rgba(var(--orange-rgb),.08)' : 'var(--surface-2)',
        border: `1px solid ${warn ? 'rgba(var(--orange-rgb),.3)' : 'var(--border-2)'}`,
      }}
    >
      <span style={{ fontSize: 13, flexShrink: 0 }}>{warn ? '🔌' : ''}</span>
      <span style={{ flex: 1 }}>{children}</span>
      {onRetry && (
        <button className="btn btn-ghost btn-sm" style={{ flexShrink: 0 }} onClick={onRetry}>
          ↻ Retry
        </button>
      )}
    </div>
  )
}

// Reusable CSS spinner; reused anywhere a loading indicator is needed.
export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <div
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        borderRadius: '50%',
        border: '2px solid var(--border-2)',
        borderTopColor: 'var(--accent)',
        animation: 'spin 0.7s linear infinite',
        verticalAlign: 'middle',
      }}
    />
  )
}
