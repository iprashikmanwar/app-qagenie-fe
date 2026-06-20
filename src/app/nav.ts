/**
 * Navigation + topbar metadata, ported from the mock-up's sidebar and `TB`
 * title map. `path` is the router path; `id` matches the original screen id
 * and is used as the topbar key.
 */
export interface NavItem {
  id: string
  path: string
  label: string
  icon: string
  /** topbar title */
  title: string
  /** topbar breadcrumb */
  crumb: string
  badge?: { text: string; bg: string; color: string }
}

export interface NavSection {
  heading: string
  items: NavItem[]
}

// Sidebar contents: grouped sections, in display order. Drives both the nav and topbar titles.
export const NAV_SECTIONS: NavSection[] = [
  {
    heading: 'OVERVIEW',
    items: [
      { id: 'dashboard', path: '/', label: 'Dashboard', icon: '◈', title: 'Dashboard', crumb: '' },
    ],
  },
  {
    heading: 'SETUP',
    items: [
      { id: 'project', path: '/project', label: 'Project', icon: '◫', title: 'Project', crumb: '/ Setup & Configuration' },
      {
        id: 'onboarding',
        path: '/applications',
        label: 'Applications',
        icon: '⊕',
        title: 'Applications',
        crumb: '/ Setup',
        badge: { text: '6', bg: 'var(--accent)', color: '#000' },
      },
      {
        id: 'maintenance',
        path: '/change-tracker',
        label: 'Change Tracker',
        icon: '⚡',
        title: 'Change Tracker',
        crumb: '/ Specification drift & auto-heal',
        badge: { text: '2', bg: 'var(--red)', color: '#fff' },
      },
      { id: 'users', path: '/users', label: 'Users', icon: '👤', title: 'Users', crumb: '/ Team Management' },
    ],
  },
  {
    heading: 'TESTING',
    items: [
      { id: 'scenarios', path: '/scenarios', label: 'Scenarios', icon: '≡', title: 'Test Scenario', crumb: '' },
      { id: 'coverage', path: '/coverage', label: 'Coverage', icon: '◎', title: 'Coverage', crumb: '/ Spec-Aware Intelligence' },
      { id: 'testdata', path: '/test-data', label: 'Test Data', icon: '⊞', title: 'Test Data', crumb: '/ PaymentAPI' },
      { id: 'testflows', path: '/test-flows', label: 'Test Flows', icon: '⤳', title: 'Test Flows', crumb: '/ Chained scenarios' },
      { id: 'execution', path: '/execution', label: 'Execution', icon: '▶', title: 'Execution', crumb: '/ Smoke Suite' },
    ],
  },
  {
    heading: 'INSIGHTS',
    items: [
      { id: 'reports', path: '/reports', label: 'Reports', icon: '◎', title: 'Reports', crumb: '/ Run #142' },
      {
        id: 'aiusage',
        path: '/ai-usage',
        label: 'AI Usage',
        icon: '◈',
        title: 'AI Usage',
        crumb: '/ Token consumption',
        badge: { text: '0', bg: 'rgba(var(--purple-rgb),.25)', color: 'var(--purple)' },
      },
    ],
  },
]

// Flattened list of every nav item; handy for looking up a route by its navId.
export const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items)

/** Static integration links (no route yet). */
export const INTEGRATION_LINKS = [
  { label: 'Jira', icon: '◉' },
  { label: 'CI/CD', icon: '⌥' },
]
