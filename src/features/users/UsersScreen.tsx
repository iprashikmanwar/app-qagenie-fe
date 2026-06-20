// Users screen: team roster with role stats, invite flow, role editing, and a role-permissions matrix.
import { useCallback, useState } from 'react'
import { usersService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, Tag } from '@/components/ui'
import type { PermissionMatrixRow, User } from '@/types'

const ROLE_COLORS: Record<string, string> = {
  Admin: 'var(--red)',
  'QA Lead': 'var(--accent)',
  'QA Engineer': 'var(--orange)',
  'Requirement Engineer': 'var(--purple)',
  'Business User': '#4db8ff',
  Viewer: 'var(--text-dim)',
}
const ROLE_DESC: Record<string, string> = {
  Admin: 'Full access — manage users, project, all settings',
  'QA Lead': 'Create & approve scenarios, manage test suites, view sign-off status',
  'QA Engineer': 'Create scenarios, run tests, manage test data & flows',
  'Requirement Engineer': 'Write scenarios from requirements, run tests, view coverage',
  'Business User': 'View-only all pages · Sign-off permission on Reports only',
  Viewer: 'Read-only access across all sections — no create, edit or sign-off',
}
const AV_BG: Record<string, string> = {
  Admin: 'rgba(var(--red-rgb),.18)',
  'QA Lead': 'rgba(var(--accent-rgb),.18)',
  'QA Engineer': 'rgba(var(--orange-rgb),.18)',
  'Requirement Engineer': 'rgba(var(--purple-rgb),.18)',
  'Business User': 'rgba(77,184,255,.15)',
  Viewer: 'rgba(255,255,255,.05)',
}
// Order used to rotate a user's role on "Edit Role" and to populate the invite dropdown.
const ROLE_CYCLE = ['QA Engineer', 'QA Lead', 'Requirement Engineer', 'Business User', 'Admin', 'Viewer']

const STAT_DEFS: { role: string; label: string; tone: string; color: string }[] = [
  { role: 'Admin', label: 'Admins', tone: 'r', color: 'var(--red)' },
  { role: 'QA Lead', label: 'QA Leads', tone: 'g', color: 'var(--accent)' },
  { role: 'QA Engineer', label: 'QA Engineers', tone: 'o', color: 'var(--orange)' },
  { role: 'Requirement Engineer', label: 'Req. Engineers', tone: 'p', color: 'var(--purple)' },
  { role: 'Business User', label: 'Business Users', tone: '', color: '#4db8ff' },
]

// Hard-coded signed-in user; used to mark the "You" row and disable self actions.
const CURRENT_USER = 'Alex Chen'

// Top-level screen: loads users, then renders stats, invite form, member table, and permissions matrix.
export function UsersScreen() {
  const load = useCallback((signal: AbortSignal) => usersService.list({ signal }), [])
  const state = useAsync(load)
  const [showAdd, setShowAdd] = useState(false)
  const [invite, setInvite] = useState({ email: '', name: '', role: 'QA Engineer' })
  const [inviteDone, setInviteDone] = useState(false)
  const [showPerms, setShowPerms] = useState(false)
  const [busy, setBusy] = useState(false)

  // Build avatar initials from a full name (e.g. "Jane Smith" -> "JS").
  const initials = (name: string) =>
    name
      .split(' ')
      .map((w) => w[0])
      .join('')

  // Send the invite, reset the form, and reload the roster.
  async function sendInvite() {
    setBusy(true)
    try {
      await usersService.invite({
        email: invite.email || 'user@company.com',
        name: invite.name || 'New User',
        role: invite.role,
      })
      setInviteDone(true)
      setInvite({ email: '', name: '', role: 'QA Engineer' })
      state.reload()
    } finally {
      setBusy(false)
    }
  }

  // Advance the user to the next role in ROLE_CYCLE (wraps around), then reload.
  async function editRole(u: User) {
    const next = ROLE_CYCLE[(ROLE_CYCLE.indexOf(u.role) + 1) % ROLE_CYCLE.length]
    await usersService.updateRole(u.id, next)
    state.reload()
  }
  // Remove a user from the project and reload the roster.
  async function remove(u: User) {
    await usersService.remove(u.id)
    state.reload()
  }

  return (
    <div className="screen active" id="screen-users">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 'bold', color: 'var(--text)', marginBottom: 4 }}>Users</div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            Manage team members, roles and access for this project.
          </div>
        </div>
        <button className="btn btn-green" onClick={() => setShowAdd((s) => !s)}>
          + Invite User
        </button>
      </div>

      <AsyncBoundary state={state} fallback={[]}>
        {(users) => {
          // Derived tallies for the stat cards and header badge.
          const count = (role: string) => users.filter((u) => u.role === role).length
          const pending = users.filter((u) => u.status === 'pending').length
          const active = users.filter((u) => u.status === 'active').length
          return (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 10, marginBottom: 16 }}>
                {STAT_DEFS.map((s) => (
                  <div
                    key={s.role}
                    className={`stat-card${s.tone ? ' ' + s.tone : ''}`}
                    style={s.tone ? undefined : { borderColor: 'rgba(77,184,255,.4)' }}
                  >
                    <div className="stat-lbl">{s.label}</div>
                    <div className="stat-val" style={{ color: s.color }}>
                      {count(s.role)}
                    </div>
                  </div>
                ))}
                <div className="stat-card">
                  <div className="stat-lbl">Pending</div>
                  <div className="stat-val" style={{ color: 'var(--text-dim)' }}>
                    {pending}
                  </div>
                </div>
              </div>

              {/* Invite form, toggled by the "Invite User" button */}
              {showAdd && (
                <div style={{ marginBottom: 14 }}>
                  <Card
                    title="INVITE NEW USER"
                    headerRight={
                      <button className="btn btn-ghost btn-sm" onClick={() => setShowAdd(false)}>
                        ✕ Cancel
                      </button>
                    }
                  >
                    <div style={{ padding: 16 }}>
                      <div className="row3">
                        <div className="fld">
                          <label>Email Address *</label>
                          <input
                            placeholder="name@company.com"
                            value={invite.email}
                            onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                          />
                        </div>
                        <div className="fld">
                          <label>Full Name *</label>
                          <input
                            placeholder="Jane Smith"
                            value={invite.name}
                            onChange={(e) => setInvite({ ...invite, name: e.target.value })}
                          />
                        </div>
                        <div className="fld">
                          <label>Role *</label>
                          <select
                            value={invite.role}
                            onChange={(e) => setInvite({ ...invite, role: e.target.value })}
                          >
                            {ROLE_CYCLE.map((r) => (
                              <option key={r}>{r}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <button className="btn btn-green" onClick={sendInvite} disabled={busy}>
                        ✉ Send Invite
                      </button>
                      {inviteDone && (
                        <div className="success-box" style={{ marginTop: 10 }}>
                          ✅ Invite sent. User will receive an email to join the project.
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              )}

              <Card
                title="TEAM MEMBERS"
                headerRight={
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 9, color: 'var(--text-dim)' }}>Role:</span>
                    {Object.entries(ROLE_COLORS).map(([role, color]) => (
                      <span key={role} style={{ fontSize: 9, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
                        {role === 'Requirement Engineer' ? 'Req. Engineer' : role}
                      </span>
                    ))}
                    <Tag>
                      {active} active · {pending} pending
                    </Tag>
                  </div>
                }
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                  <thead>
                    <tr style={{ background: 'var(--surface-2)' }}>
                      {['User', 'Role', 'Status', 'Scenarios Created', 'Last Active', 'Actions'].map((h, i) => (
                        <th
                          key={h}
                          style={{
                            padding: '8px 14px',
                            textAlign: i === 0 || i === 1 ? 'left' : 'center',
                            color: 'var(--text-dim)',
                            fontSize: 9,
                            textTransform: 'uppercase',
                            letterSpacing: '.5px',
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {/* One row per team member; the signed-in user's row hides edit/remove actions */}
                    {users.map((u) => {
                      const rc = ROLE_COLORS[u.role] ?? 'var(--text-dim)'
                      const isYou = u.name === CURRENT_USER
                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div
                                style={{
                                  width: 32,
                                  height: 32,
                                  borderRadius: '50%',
                                  background: AV_BG[u.role] ?? 'rgba(255,255,255,.05)',
                                  border: `1px solid ${rc}`,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 10,
                                  fontWeight: 'bold',
                                  color: rc,
                                }}
                              >
                                {initials(u.name)}
                              </div>
                              <div>
                                <div style={{ fontWeight: 'bold', fontSize: 11 }}>
                                  {u.name}
                                  {isYou && <span style={{ fontSize: 9, color: 'var(--accent)' }}> ● You</span>}
                                </div>
                                <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ color: rc, fontSize: 11, fontWeight: 'bold' }}>{u.role}</div>
                            <div style={{ fontSize: 9, color: 'var(--text-dim)', marginTop: 2, maxWidth: 180, lineHeight: 1.5 }}>
                              {ROLE_DESC[u.role] ?? ''}
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            {u.status === 'active' ? <Tag tone="g">● Active</Tag> : <Tag tone="o">⏳ Pending</Tag>}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center', fontWeight: 'bold', color: 'var(--text)' }}>
                            {u.role === 'Business User' ? <span style={{ color: 'var(--text-dim)' }}>—</span> : u.scenarios}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center', fontSize: 10, color: 'var(--text-dim)' }}>
                            {u.lastActive}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            {isYou ? (
                              <span style={{ fontSize: 10, color: 'var(--text-dimm)' }}>—</span>
                            ) : (
                              <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                                <button className="btn btn-ghost btn-sm" onClick={() => editRole(u)}>
                                  Edit Role
                                </button>
                                <button
                                  className="btn btn-sm"
                                  style={{
                                    background: 'rgba(var(--red-rgb),.08)',
                                    border: '1px solid rgba(var(--red-rgb),.25)',
                                    color: 'var(--red)',
                                  }}
                                  onClick={() => remove(u)}
                                >
                                  Remove
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </Card>

              <PermissionsMatrix show={showPerms} onToggle={() => setShowPerms((s) => !s)} />
            </>
          )
        }}
      </AsyncBoundary>
    </div>
  )
}

// Renders a coloured permission pill (edit/view/create/run/signoff) or a dash when none.
function PermBadge({ v }: { v: string }) {
  const map: Record<string, { bg: string; color: string; border: string; label: string }> = {
    edit: { bg: 'rgba(var(--accent-rgb),.1)', color: 'var(--accent)', border: 'rgba(var(--accent-rgb),.3)', label: '✎ Edit' },
    view: { bg: 'var(--surface-2)', color: 'var(--text-dim)', border: 'var(--border-2)', label: '👁 View' },
    create: { bg: 'rgba(var(--purple-rgb),.1)', color: 'var(--purple)', border: 'rgba(var(--purple-rgb),.3)', label: '+ Create' },
    run: { bg: 'rgba(var(--orange-rgb),.1)', color: 'var(--orange)', border: 'rgba(var(--orange-rgb),.3)', label: '▶ Run' },
    signoff: { bg: 'rgba(77,184,255,.12)', color: '#4db8ff', border: 'rgba(77,184,255,.35)', label: '✓ Sign Off' },
  }
  const s = map[v]
  if (!s) return <span style={{ color: 'var(--text-dimm)', fontSize: 12 }}>—</span>
  return (
    <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, background: s.bg, color: s.color, border: `1px solid ${s.border}` }}>
      {s.label}
    </span>
  )
}

// Collapsible table showing what each role can do per app section; lazy-loads when expanded.
function PermissionsMatrix({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  const load = useCallback((signal: AbortSignal) => usersService.rolePermissions({ signal }), [])
  // Re-fetch the matrix each time it is shown (the [show] dep re-runs the loader).
  const state = useAsync(load, [show])
  const cols: (keyof PermissionMatrixRow)[] = ['admin', 'lead', 'qa', 're', 'biz', 'viewer']
  const headers = [
    { label: 'Admin', color: 'var(--red)' },
    { label: 'QA Lead', color: 'var(--accent)' },
    { label: 'QA Engineer', color: 'var(--orange)' },
    { label: 'Req. Engineer', color: 'var(--purple)' },
    { label: 'Business User', color: '#4db8ff' },
    { label: 'Viewer', color: 'var(--text-dim)' },
  ]
  return (
    <Card
      title="ROLE PERMISSIONS MATRIX"
      style={{ marginTop: 16 }}
      headerRight={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={onToggle}>
          <Tag>What each role can do</Tag>
          <span style={{ fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
            {show ? 'Hide ▴' : 'Show ▾'}
          </span>
        </div>
      }
    >
      {show && (
        <div style={{ overflowX: 'auto' }}>
          <AsyncBoundary state={state} minHeight={120}>
            {(rows) => (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
                <thead>
                  <tr style={{ background: 'var(--surface-2)' }}>
                    <th style={{ padding: '9px 14px', textAlign: 'left', color: 'var(--text-dim)', fontSize: 9, textTransform: 'uppercase', letterSpacing: '.5px', minWidth: 160 }}>
                      Section
                    </th>
                    {headers.map((h) => (
                      <th key={h.label} style={{ padding: '9px 10px', textAlign: 'center', color: h.color, fontSize: 9, textTransform: 'uppercase', letterSpacing: '.5px', fontWeight: 'bold' }}>
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.section} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '9px 14px' }}>
                        <div style={{ fontWeight: 'bold', fontSize: 11 }}>{r.section}</div>
                        <div style={{ fontSize: 9, color: 'var(--text-dim)', marginTop: 2 }}>{r.desc}</div>
                      </td>
                      {cols.map((c) => (
                        <td key={c} style={{ padding: '9px 10px', textAlign: 'center' }}>
                          <PermBadge v={r[c]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </AsyncBoundary>
        </div>
      )}
    </Card>
  )
}
