/** Reports screen: test-run results — pass/fail donut, run comparison, flakiness, failures, coverage gaps. */
import { useCallback } from 'react'
import { reportsService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, Tag } from '@/components/ui'
import type { ReportSummary } from '@/types'

export function ReportsScreen() {
  // Load the latest report summary from the backend.
  const load = useCallback((signal: AbortSignal) => reportsService.get({ signal }), [])
  const state = useAsync(load)
  return (
    <div className="screen active" id="screen-reports">
      <AsyncBoundary
        state={state}
        fallback={{ stats: [], passed: 0, failed: 0, flakiness: [], failures: [], uncovered: [], partial: [] }}
      >
        {(data) => <ReportsBody data={data} />}
      </AsyncBoundary>
    </div>
  )
}

// Renders all report sections once data has loaded.
function ReportsBody({ data }: { data: ReportSummary }) {
  // Derived totals for the donut and comparison bars (guard against divide-by-zero).
  const total = data.passed + data.failed
  const passRate = total ? Math.round((data.passed / total) * 100) : 0

  return (
    <>
      {/* summary stat row */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(data.stats.length, 7)},1fr)`, gap: 10, marginBottom: 16 }}>
        {data.stats.map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-lbl">{s.label}</div>
            <div className="stat-val" style={{ color: s.tone ?? 'var(--text)', fontSize: 20 }}>
              {s.value}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 14, marginBottom: 14 }}>
        {/* Donut */}
        <Card title="PASS / FAIL">
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Donut passed={data.passed} failed={data.failed} passRate={passRate} />
            <div style={{ display: 'flex', gap: 16 }}>
              <Legend color="var(--accent)" label={`Passed · ${data.passed}`} />
              <Legend color="var(--red)" label={`Failed · ${data.failed}`} />
            </div>
          </div>
        </Card>

        {/* Comparison vs previous run */}
        <Card title="VS PREVIOUS RUN">
          <div style={{ padding: 16 }}>
            {data.prevRun ? (
              <>
                <CompareBar label="This run" passed={data.passed} total={total} />
                <CompareBar label="Previous run" passed={data.prevRun.passed} total={data.prevRun.passed + data.prevRun.failed} />
                <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-3)' }}>
                  {data.passed - data.prevRun.passed >= 0 ? (
                    <span style={{ color: 'var(--accent)' }}>↑ {data.passed - data.prevRun.passed} more passing</span>
                  ) : (
                    <span style={{ color: 'var(--red)' }}>↓ {data.prevRun.passed - data.passed} fewer passing</span>
                  )}{' '}
                  than the previous run.
                </div>
              </>
            ) : (
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>No previous run to compare against.</div>
            )}
            {data.aiAnalysis && (
              <div className="ai-box" style={{ marginTop: 14 }}>
                <div className="ai-box-title">
                  ✦ AI Analysis <span className="ai-chip">Claude</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-3)', lineHeight: 1.7 }}>{data.aiAnalysis}</div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Flakiness */}
      <Card title="FLAKINESS TRACKER" headerRight={<Tag tone="o">{data.flakiness.length} flaky</Tag>} style={{ marginBottom: 14 }}>
        {data.flakiness.length === 0 ? (
          <div style={{ padding: 16, fontSize: 11, color: 'var(--accent)' }}>✓ No flaky tests detected.</div>
        ) : (
          data.flakiness.map((f) => (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: 10, color: 'var(--orange)', fontFamily: 'monospace', width: 60 }}>{f.id}</span>
              <span style={{ flex: 1, fontSize: 11 }}>{f.name}</span>
              <div className="au-bar" style={{ width: 120 }}>
                <div className="au-bar-fill" style={{ width: `${f.rate}%`, background: 'var(--orange)' }} />
              </div>
              <span style={{ fontSize: 10, color: 'var(--orange)', width: 40, textAlign: 'right' }}>{f.rate}%</span>
            </div>
          ))
        )}
      </Card>

      {/* Failures */}
      <Card title="FAILURES" headerRight={<Tag tone="r">{data.failures.length}</Tag>} style={{ marginBottom: 14 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ background: 'var(--surface-2)' }}>
              {['ID', 'Scenario', 'Endpoint', 'Error'].map((h) => (
                <th key={h} style={{ padding: '8px 14px', textAlign: 'left', fontSize: 9, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.5px', fontWeight: 'normal' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.failures.map((f) => (
              <tr key={f.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '9px 14px', color: 'var(--red)', fontFamily: 'monospace', fontSize: 10 }}>{f.id}</td>
                <td style={{ padding: '9px 14px', fontWeight: 'bold' }}>{f.name}</td>
                <td style={{ padding: '9px 14px', fontFamily: 'monospace', fontSize: 10, color: 'var(--text-dim)' }}>{f.ep}</td>
                <td style={{ padding: '9px 14px', fontSize: 10, color: 'var(--red)' }}>{f.error}</td>
              </tr>
            ))}
            {data.failures.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: 20, textAlign: 'center', color: 'var(--accent)', fontSize: 11 }}>
                  ✓ No failures in this run.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <Card title="UNCOVERED ENDPOINTS">
          <div style={{ padding: 14 }}>
            {data.uncovered.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--accent)' }}>✓ Every endpoint has coverage.</div>
            ) : (
              data.uncovered.map((ep) => (
                <div key={ep} style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--red)', padding: '5px 0' }}>
                  ✗ {ep}
                </div>
              ))
            )}
          </div>
        </Card>
        <Card title="PARTIAL COVERAGE">
          <div style={{ padding: 14 }}>
            {data.partial.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>No partially covered endpoints.</div>
            ) : (
              data.partial.map((p) => (
                <div key={p.ep} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}>
                  <span style={{ flex: 1, fontSize: 10, fontFamily: 'monospace' }}>{p.ep}</span>
                  <div className="au-bar" style={{ width: 100 }}>
                    <div className="au-bar-fill" style={{ width: `${(p.covered / p.total) * 100}%`, background: 'var(--orange)' }} />
                  </div>
                  <span style={{ fontSize: 10, color: 'var(--text-dim)', width: 40, textAlign: 'right' }}>
                    {p.covered}/{p.total}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </>
  )
}

// SVG donut chart showing the pass-rate; green arc length is proportional to passed/total.
function Donut({ passed, failed, passRate }: { passed: number; failed: number; passRate: number }) {
  const r = 52
  const c = 2 * Math.PI * r // full circumference
  const total = passed + failed || 1
  const passLen = (passed / total) * c // arc length for the passing segment
  return (
    <svg width={140} height={140} viewBox="0 0 140 140">
      <circle cx={70} cy={70} r={r} fill="none" stroke="var(--red)" strokeWidth={16} />
      <circle
        cx={70}
        cy={70}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={16}
        strokeDasharray={`${passLen} ${c - passLen}`}
        strokeDashoffset={c / 4}
        transform="rotate(-90 70 70)"
      />
      <text x={70} y={66} textAnchor="middle" fontSize={22} fontWeight="bold" fill="var(--text)">
        {passRate}%
      </text>
      <text x={70} y={84} textAnchor="middle" fontSize={9} fill="var(--text-dim)">
        PASS RATE
      </text>
    </svg>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--text-3)' }}>
      <span style={{ width: 9, height: 9, borderRadius: 2, background: color }} />
      {label}
    </span>
  )
}

// Horizontal pass-rate bar used to compare this run against the previous one.
function CompareBar({ label, passed, total }: { label: string; passed: number; total: number }) {
  const pct = total ? Math.round((passed / total) * 100) : 0
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)', marginBottom: 4 }}>
        <span>{label}</span>
        <span>
          {passed}/{total} · {pct}%
        </span>
      </div>
      <div style={{ height: 8, borderRadius: 4, background: 'var(--surface-4)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)' }} />
      </div>
    </div>
  )
}
