/** AI Usage screen: token consumption, cost-per-feature, and model comparison, filterable by month. */
import { useCallback, useState } from 'react'
import { aiUsageService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary } from '@/components/ui'
import type { AiUsageData } from '@/types'

// Compact large token counts as e.g. "1.2M" / "3.4K".
const fmt = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n))
// Cycled palette for the per-feature share bars.
const BAR_COLORS = ['var(--accent)', 'var(--purple)', 'var(--orange)', 'var(--red)', '#9080ff', 'var(--accent)']

export function AiUsageScreen() {
  // Selected month filter; undefined means "latest".
  const [month, setMonth] = useState<string | undefined>(undefined)
  // Refetch usage data whenever the chosen month changes.
  const load = useCallback((signal: AbortSignal) => aiUsageService.get(month, { signal }), [month])
  const state = useAsync(load, [month])

  // Available months for the picker (kept readable even before data fully loads).
  const months = state.data?.months ?? []

  return (
    <div className="screen active" id="screen-aiusage">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span style={{ fontSize: 18 }}>◈</span>
            <div style={{ fontSize: 15, fontWeight: 'bold' }}>AI Token Usage</div>
            <span style={{ fontSize: 9, background: 'var(--purple)', color: '#fff', padding: '2px 8px', borderRadius: 8, letterSpacing: '.4px' }}>LIVE</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
            Track token consumption, compare models, and see cost per application & user.
          </div>
        </div>
        <div className="au-month-picker">
          <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>Month:</span>
          <select value={month ?? ''} onChange={(e) => setMonth(e.target.value || undefined)}>
            <option value="">Latest</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <AsyncBoundary state={state} fallback={{ stats: [], byFeature: [], months: [] }}>
        {(data) => <AiUsageBody data={data} />}
      </AsyncBoundary>
    </div>
  )
}

// Renders the stat cards and the per-feature cost table once usage data has loaded.
function AiUsageBody({ data }: { data: AiUsageData }) {
  // Largest share value, used to scale the share bars to full width.
  const maxShare = Math.max(1, ...data.byFeature.map((f) => f.share))
  return (
    <>
      <div className="au-grid">
        {data.stats.map((s) => (
          <div className="au-stat" key={s.label}>
            <div className="au-stat-lbl">{s.label}</div>
            <div className="au-stat-val" style={{ color: 'var(--purple)' }}>
              {s.value}
            </div>
            {s.sub && <div className="au-stat-sub">{s.sub}</div>}
          </div>
        ))}
      </div>

      <div className="au-section">
        <div className="au-sec-hd">
          <span className="au-sec-title">COST BY FEATURE</span>
          <span style={{ fontSize: 9, color: 'var(--text-dim)' }}>Tokens & cost per AI stage</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="au-table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>Feature</th>
                <th>Calls</th>
                <th>In Tokens</th>
                <th>Out Tokens</th>
                <th>Cost</th>
                <th style={{ minWidth: 140 }}>Share</th>
              </tr>
            </thead>
            <tbody>
              {data.byFeature.map((f, i) => (
                <tr key={f.feature}>
                  <td style={{ fontWeight: 'bold' }}>{f.feature}</td>
                  <td>{f.calls}</td>
                  <td style={{ color: 'var(--accent)' }}>{fmt(f.inputTokens)}</td>
                  <td style={{ color: 'var(--orange)' }}>{fmt(f.outputTokens)}</td>
                  <td style={{ color: 'var(--purple)', fontWeight: 'bold' }}>${f.cost.toFixed(4)}</td>
                  <td>
                    <div className="au-bar-wrap">
                      <div className="au-bar">
                        <div
                          className="au-bar-fill"
                          style={{ width: `${(f.share / maxShare) * 100}%`, background: BAR_COLORS[i % BAR_COLORS.length] }}
                        />
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--text-dim)', width: 38, textAlign: 'right' }}>{f.share}%</span>
                    </div>
                  </td>
                </tr>
              ))}
              {data.byFeature.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 20 }}>
                    No AI usage recorded for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="au-section">
        <div className="au-sec-hd">
          <span className="au-sec-title">
            <span className="live-dot" />
            RECENT AI CALLS
          </span>
        </div>
        <div style={{ padding: 14, fontSize: 10, color: 'var(--text-dim)', fontFamily: 'monospace' }}>
          Recent AI call log streams here as scenarios, test data and reports are generated.
        </div>
      </div>
    </>
  )
}
