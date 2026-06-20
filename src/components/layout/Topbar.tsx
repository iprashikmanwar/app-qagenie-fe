import { useMatches } from 'react-router-dom'
import { ALL_NAV_ITEMS } from '@/app/nav'
import { useTheme } from '@/context/ThemeContext'

// Resolves the active route to its nav item so the topbar can show its title/breadcrumb.
function useCurrentNav() {
  const matches = useMatches()
  // The deepest matched route carries a `navId` handle.
  for (let i = matches.length - 1; i >= 0; i--) {
    const handle = matches[i].handle as { navId?: string } | undefined
    if (handle?.navId) {
      const item = ALL_NAV_ITEMS.find((n) => n.id === handle.navId)
      if (item) return item
    }
  }
  return undefined
}

// App-wide top bar: page title/breadcrumb, theme toggle, and user menu.
export function Topbar() {
  const { theme, toggle } = useTheme()
  const nav = useCurrentNav()
  const isLight = theme === 'light'

  return (
    <div id="topbar">
      <span id="topbar-title">{nav?.title ?? 'QAGenie'}</span>
      <span id="topbar-crumb" style={{ fontSize: 11, color: 'var(--text-dimm)' }}>
        {nav?.crumb}
      </span>
      <div id="topbar-right">
        <button
          className="btn btn-ghost btn-sm"
          onClick={toggle}
          title="Toggle light / dark mode"
        >
          <span>{isLight ? '☀️' : '🌙'}</span>
          <span>{isLight ? 'Light' : 'Dark'}</span>
        </button>
        <div style={{ width: 1, height: 20, background: 'var(--border-2)', margin: '0 4px' }} />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '4px 10px',
            borderRadius: 7,
            border: '1px solid var(--border-2)',
            background: 'var(--surface-2)',
          }}
        >
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background:
                'linear-gradient(135deg,rgba(var(--purple-rgb),.5),rgba(var(--accent-rgb),.4))',
              border: '1px solid rgba(var(--purple-rgb),.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 9,
              fontWeight: 'bold',
              color: '#fff',
              flexShrink: 0,
            }}
          >
            AC
          </div>
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontSize: 11, fontWeight: 'bold', color: 'var(--text)' }}>Alex Chen</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>QA Lead</div>
          </div>
        </div>
        <button
          className="btn btn-ghost btn-sm"
          title="Sign out"
          style={{ color: 'var(--text-dim)', gap: 4 }}
        >
          <span style={{ fontSize: 12 }}>⎋</span> Logout
        </button>
      </div>
    </div>
  )
}
