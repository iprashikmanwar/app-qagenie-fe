/** Coverage screen: per-application, endpoint-level test coverage with one-click AI gap-filling. */
import { useCallback, useMemo, useState } from 'react'
import { coverageService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, Tag } from '@/components/ui'
import type { CoverageApp, CoverageEndpoint } from '@/types'

// HTTP-method-to-color map for endpoint badges.
const METHOD_COLOR: Record<string, string> = {
  GET: 'var(--accent)',
  POST: 'var(--purple)',
  PUT: 'var(--orange)',
  DELETE: 'var(--red)',
  UI: 'var(--purple)',
}

// An endpoint is "fully covered" only when it has scenarios, negative tests, a flow, and test data.
const isFull = (r: CoverageEndpoint) => r.scenarios > 0 && r.neg > 0 && r.flow && r.data

export function CoverageScreen() {
  // Load the list of applications and their endpoint coverage from the backend.
  const load = useCallback((signal: AbortSignal) => coverageService.list({ signal }), [])
  const state = useAsync(load)

  return (
    <div className="screen active" id="screen-coverage">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 'bold' }}>Coverage</div>
          <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 2 }}>
            Spec-aware test coverage across your applications. Pick an application to drill into
            endpoint-level gaps.
          </div>
        </div>
      </div>
      {/* reload lets child trigger a fresh fetch after the AI fills a coverage gap. */}
      <AsyncBoundary state={state} fallback={[]}>
        {(apps) => <CoverageBody apps={apps} reload={state.reload} />}
      </AsyncBoundary>
    </div>
  )
}

// Main coverage view: app selector, summary stats, endpoint table, and the gap list.
function CoverageBody({ apps, reload }: { apps: CoverageApp[]; reload: () => void }) {
  const [appName, setAppName] = useState(apps[0]?.app ?? '') // currently selected application
  const [pendingFix, setPendingFix] = useState<Record<string, boolean>>({}) // in-flight fix buttons (keyed)
  const [doneGaps, setDoneGaps] = useState<Record<string, boolean>>({}) // gaps already fixed this session

  // Resolve the selected app object (falling back to the first one).
  const app = useMemo(() => apps.find((a) => a.app === appName) ?? apps[0], [apps, appName])
  const rows = app?.endpoints ?? []

  // Derived coverage summary numbers for the stat cards and the percent tag.
  const totalEp = rows.length
  const coveredEp = rows.filter((r) => r.scenarios > 0).length
  const totalSc = rows.reduce((a, r) => a + r.scenarios, 0)
  const missingNeg = rows.filter((r) => r.scenarios > 0 && r.neg === 0).length
  const missingData = rows.filter((r) => r.scenarios > 0 && !r.data).length
  const pct = totalEp ? Math.round((coveredEp / totalEp) * 100) : 0
  const pctTone = pct === 100 ? 'g' : pct >= 60 ? 'o' : 'r' // green / orange / red tone by coverage %

  // Endpoints that are not yet fully covered — drive the "Coverage Gaps" section.
  const gapRows = rows.filter((r) => !isFull(r))

  // Ask the backend AI to fill all gaps for a single endpoint, then refresh.
  async function fixEndpoint(idx: number) {
    const key = `${appName}:${idx}`
    setPendingFix((p) => ({ ...p, [key]: true }))
    try {
      await coverageService.fixGap(appName, `${rows[idx].method} ${rows[idx].path}`)
      reload()
    } finally {
      setPendingFix((p) => ({ ...p, [key]: false }))
    }
  }
  // Generate scenarios for every gap across the app in one shot, then refresh.
  async function generateAll() {
    setPendingFix((p) => ({ ...p, __all: true }))
    try {
      await coverageService.generateAll()
      reload()
    } finally {
      setPendingFix((p) => ({ ...p, __all: false }))
    }
  }
  // Fix a single specific gap (e.g. negative tests / test data) and mark it done locally.
  async function fixGap(gapKey: string, ep: string) {
    setPendingFix((p) => ({ ...p, [gapKey]: true }))
    try {
      await coverageService.fixGap(appName, ep)
      setDoneGaps((d) => ({ ...d, [gapKey]: true }))
    } finally {
      setPendingFix((p) => ({ ...p, [gapKey]: false }))
    }
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Application:</span>
        <select
          value={appName}
          onChange={(e) => setAppName(e.target.value)}
          style={{
            background: 'var(--surface-2)',
            border: '1px solid var(--border-2)',
            borderRadius: 6,
            padding: '6px 10px',
            color: 'var(--text)',
            fontFamily: 'monospace',
            fontSize: 11,
            outline: 'none',
            cursor: 'pointer',
          }}
        >
          {apps.map((a) => (
            <option key={a.app}>{a.app}</option>
          ))}
        </select>
        <Tag tone={pctTone}>{pct}% covered</Tag>
        <button
          className="btn btn-purple btn-sm"
          style={{ marginLeft: 'auto' }}
          onClick={generateAll}
          disabled={pendingFix.__all}
        >
          {pendingFix.__all ? '⏳ Generating…' : '✦ Generate Scenarios for All Gaps'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 16 }}>
        <div className="stat-card g">
          <div className="stat-lbl">Endpoint Coverage</div>
          <div className="stat-val" style={{ color: 'var(--accent)' }}>
            {coveredEp}/{totalEp}
          </div>
          <div className="stat-delta up">{pct}%</div>
        </div>
        <div className="stat-card">
          <div className="stat-lbl">Total Scenarios</div>
          <div className="stat-val">{totalSc}</div>
          <div className="stat-delta">across {totalEp} endpoints</div>
        </div>
        <div className="stat-card r">
          <div className="stat-lbl">Missing Negative</div>
          <div className="stat-val" style={{ color: 'var(--red)' }}>
            {missingNeg}
          </div>
          <div className="stat-delta dn">endpoints with no negative tests</div>
        </div>
        <div className="stat-card o">
          <div className="stat-lbl">Data Gaps</div>
          <div className="stat-val" style={{ color: 'var(--orange)' }}>
            {missingData}
          </div>
          <div className="stat-delta dn">endpoints missing test data</div>
        </div>
      </div>

      <Card title="ENDPOINT COVERAGE" headerRight={<Tag>{app?.spec ?? `${totalEp} endpoints`}</Tag>} style={{ marginBottom: 16 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ background: 'var(--surface-2)' }}>
              {['Endpoint', 'Scenarios', 'Positive', 'Negative', 'Flow', 'Data', 'Status', ''].map((h, i) => (
                <th
                  key={h || i}
                  style={{
                    padding: '9px 12px',
                    textAlign: i === 0 ? 'left' : 'center',
                    fontSize: 9,
                    color: 'var(--text-dim)',
                    textTransform: 'uppercase',
                    letterSpacing: '.5px',
                    fontWeight: 'normal',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              // Per-row status: no scenarios at all, fully covered, or partial with a list of issues.
              const noSc = r.scenarios === 0
              const full = isFull(r)
              const issues: string[] = []
              if (noSc) issues.push('no scenarios')
              else {
                if (r.neg === 0) issues.push('no negative')
                if (!r.flow) issues.push('no flow')
                if (!r.data) issues.push('no test data')
              }
              const dim = <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>—</span>
              const key = `${appName}:${idx}`
              return (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '9px 12px' }}>
                    <span style={{ color: METHOD_COLOR[r.method], fontWeight: 'bold', marginRight: 8, fontSize: 10 }}>
                      {r.method}
                    </span>
                    <span style={{ fontFamily: 'monospace', fontSize: 10 }}>{r.path}</span>
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center', fontWeight: 'bold', color: 'var(--text)' }}>
                    {r.scenarios}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center', color: 'var(--accent)' }}>
                    {noSc ? dim : r.pos}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    {noSc ? dim : <span style={{ color: r.neg > 0 ? 'var(--text)' : 'var(--red)' }}>{r.neg}</span>}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    {noSc ? dim : r.flow ? <span style={{ color: 'var(--accent)' }}>✓</span> : <span style={{ color: 'var(--red)' }}>✗</span>}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    {noSc ? dim : r.data ? <span style={{ color: 'var(--accent)' }}>✓</span> : <span style={{ color: 'var(--red)' }}>✗</span>}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    {noSc ? <Tag tone="r">⚠ Uncovered</Tag> : full ? <Tag tone="g">✓ Full</Tag> : <Tag tone="o">⚡ Partial</Tag>}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    {full ? (
                      <span style={{ color: 'var(--text-dimm)', fontSize: 10 }}>—</span>
                    ) : (
                      <button
                        className="btn btn-sm"
                        style={{
                          background: 'rgba(var(--accent-rgb),.1)',
                          border: '1px solid rgba(var(--accent-rgb),.3)',
                          color: 'var(--accent)',
                          fontSize: 9,
                          padding: '3px 8px',
                        }}
                        disabled={pendingFix[key]}
                        onClick={() => fixEndpoint(idx)}
                      >
                        {pendingFix[key]
                          ? '⏳ Fixing…'
                          : noSc
                          ? '✦ Generate Scenarios'
                          : `✦ Fix ${issues.length} issue${issues.length > 1 ? 's' : ''}`}
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>

      <Card title="COVERAGE GAPS">
        <div style={{ padding: 14 }}>
          {gapRows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 24, color: 'var(--accent)', fontSize: 12 }}>
              ✓ All endpoints have full coverage!
            </div>
          ) : (
            gapRows.map((r, i) => {
              const gaps = buildGaps(r)
              const ep = `${r.method} ${r.path}`
              return (
                <div
                  key={i}
                  style={{
                    marginBottom: 12,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border-2)',
                    borderRadius: 8,
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: METHOD_COLOR[r.method] ?? 'var(--text)', fontWeight: 'bold', fontSize: 10 }}>{r.method}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 'bold' }}>{r.path}</span>
                    <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-dim)' }}>
                      {r.scenarios} scenario{r.scenarios !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {gaps.map((g, gi) => {
                    const gapKey = `${appName}:${i}:${gi}`
                    return (
                      <div key={gi} style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border)' }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: g.color, flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 11, fontWeight: 'bold', color: 'var(--text)', marginBottom: 2 }}>{g.label}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{g.desc}</div>
                        </div>
                        {doneGaps[gapKey] ? (
                          <span style={{ fontSize: 10, color: 'var(--accent)' }}>✓ Done</span>
                        ) : (
                          <button
                            className="btn btn-sm"
                            style={{ background: 'rgba(var(--accent-rgb),.1)', border: '1px solid rgba(var(--accent-rgb),.3)', color: 'var(--accent)', fontSize: 9 }}
                            disabled={pendingFix[gapKey]}
                            onClick={() => fixGap(gapKey, ep)}
                          >
                            {pendingFix[gapKey] ? '⏳ Working…' : `✦ ${g.action}`}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>
      </Card>
    </>
  )
}

interface Gap {
  label: string
  desc: string
  action: string
  color: string
}

// Turns an endpoint's coverage flags into a list of human-readable gaps with fix actions.
function buildGaps(r: CoverageEndpoint): Gap[] {
  const gaps: Gap[] = []
  if (r.scenarios === 0) {
    gaps.push({
      label: 'No scenarios',
      desc: 'No test scenarios exist for this endpoint.',
      action: 'Generate Scenarios',
      color: 'var(--red)',
    })
    return gaps
  }
  if (r.neg === 0)
    gaps.push({
      label: 'No negative scenarios',
      desc: 'Only positive paths tested. Add validation failure, auth, and boundary tests.',
      action: 'Generate Negative Scenarios',
      color: 'var(--orange)',
    })
  if (!r.flow)
    gaps.push({
      label: 'Not in any test flow',
      desc: 'This endpoint is not included in any chained test flow. End-to-end coverage missing.',
      action: 'Create Test Flow',
      color: 'var(--purple)',
    })
  if (!r.data)
    gaps.push({
      label: 'Missing test data',
      desc: `Scenarios reference fields like ${r.fields.slice(0, 2).join(', ')} but no test data records exist.`,
      action: 'Generate Test Data',
      color: 'var(--orange)',
    })
  return gaps
}
