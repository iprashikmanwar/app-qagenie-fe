import { NavLink } from 'react-router-dom'
import { INTEGRATION_LINKS, NAV_SECTIONS } from '@/app/nav'

// Left navigation: logo, grouped route links (data-driven from @/app/nav), and integrations.
export function Sidebar() {
  return (
    <div id="sidebar">
      <div className="logo">
        <div className="logo-name">
          QA<span>Genie</span>
        </div>
        <div className="logo-sub">WISH. TEST. SHIP.</div>
      </div>

      {/* Render each nav section; NavLink auto-applies the active class for the current route */}
      {NAV_SECTIONS.map((section) => (
        <div key={section.heading}>
          <div className="nav-sec">{section.heading}</div>
          {section.items.map((item) => (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span>{item.icon}</span> {item.label}
              {item.badge && (
                <span
                  className="nav-badge"
                  style={{ background: item.badge.bg, color: item.badge.color }}
                >
                  {item.badge.text}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      ))}

      <div className="nav-sec">INTEGRATIONS</div>
      {INTEGRATION_LINKS.map((link) => (
        <div className="nav-item" key={link.label}>
          <span>{link.icon}</span> {link.label}
        </div>
      ))}
      <div style={{ flex: 1 }} />
    </div>
  )
}
