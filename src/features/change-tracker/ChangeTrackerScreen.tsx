/** Auto-Heal / Change Tracker screen: detects spec drift for onboarded apps and repairs impacted tests. */
import { useCallback, useState } from 'react'
import { changeTrackerService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, Tag } from '@/components/ui'
import type { Application, ChangeAnalysis, DetectedChange, DiffLine } from '@/types'

// Button label per change kind (added / removed / renamed).
const fixLabel = (k: DetectedChange['kind']) =>
  k === 'added' ? 'Add coverage' : k === 'removed' ? 'Remove usage' : 'Fix test & data'

export function ChangeTrackerScreen() {
  // Load the list of onboarded applications to analyze.
  const load = useCallback((signal: AbortSignal) => changeTrackerService.apps({ signal }), [])
  const state = useAsync(load)

  return (
    <div className="screen active" id="screen-maintenance">
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span style={{ fontSize: 18 }}>⚡</span>
          <div style={{ fontSize: 15, fontWeight: 'bold' }}>Auto-Heal</div>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 6, lineHeight: 1.7, maxWidth: 720 }}>
          When an onboarded application's specification changes on the server, Auto-Heal fetches the
          latest spec, compares it against the baseline, and repairs the impacted tests & datasets
          automatically — no manual version tracking required.
        </div>
      </div>
      <AsyncBoundary state={state} fallback={[]}>
        {(apps) => <ChangeTrackerBody apps={apps} />}
      </AsyncBoundary>
    </div>
  )
}

// Lets the user pick an app, run drift analysis, and apply fixes one-by-one or all at once.
function ChangeTrackerBody({ apps }: { apps: Application[] }) {
  const [selApp, setSelApp] = useState<string | null>(null) // selected application id
  const [analysis, setAnalysis] = useState<ChangeAnalysis | null>(null) // result of the last analyze run
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [healed, setHealed] = useState(false) // true once every detected change is fixed

  // Select an app and reset any prior analysis/state.
  function select(id: string) {
    setSelApp(id)
    setAnalysis(null)
    setError(null)
    setHealed(false)
  }

  // Compare the selected app's local spec against the latest server spec.
  async function analyze() {
    if (!selApp) return
    setAnalyzing(true)
    setError(null)
    setHealed(false)
    try {
      setAnalysis(await changeTrackerService.analyze(selApp))
    } catch (e) {
      setError((e as Error).message || 'Analysis unavailable — connect the QAGenie backend.')
    } finally {
      setAnalyzing(false)
    }
  }

  // Mark a single change as fixed (optimistic), persist it, and flag fully-healed if all are done.
  async function fixOne(change: DetectedChange) {
    if (!selApp || !analysis) return
    setAnalysis({
      ...analysis,
      changes: analysis.changes.map((c) => (c.id === change.id ? { ...c, fixed: true } : c)),
    })
    try {
      await changeTrackerService.fix(selApp, change.id)
    } catch (e) {
      console.warn('fix failed (backend offline?)', e)
    }
    setAnalysis((a) => {
      if (a && a.changes.every((c) => c.fixed)) setHealed(true)
      return a
    })
  }
  // Fix every detected change at once.
  async function healAll() {
    if (!selApp || !analysis) return
    setAnalysis({ ...analysis, changes: analysis.changes.map((c) => ({ ...c, fixed: true })) })
    setHealed(true)
    try {
      await changeTrackerService.healAll(selApp)
    } catch (e) {
      console.warn('healAll failed (backend offline?)', e)
    }
  }

  const selectedApp = apps.find((a) => a.id === selApp) // resolved selected app object

  return (
    <>
      {/* Card 1: pick an application to analyze. */}
      <Card
        title="ONBOARDED APPLICATIONS"
        headerRight={<Tag tone="p">{apps.length} applications</Tag>}
        style={{ marginBottom: 16 }}
      >
        <div style={{ maxHeight: 200, overflowY: 'auto' }}>
          {apps.map((app) => (
            <div
              key={app.id}
              className={`mh-app-row${selApp === app.id ? ' sel' : ''}`}
              onClick={() => select(app.id)}
            >
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: app.dotColor ?? 'var(--accent)', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 'bold' }}>{app.name}</div>
                <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 2 }}>
                  {app.subtitle ?? `${app.source ?? app.id} · ${app.specFormat ?? '—'} · ${app.endpointCount} endpoints · ${app.scenarioCount} scenarios`}
                </div>
              </div>
              {app.pendingChanges ? (
                <Tag tone="o">{app.pendingChanges} spec changes</Tag>
              ) : (
                <Tag tone="g">Up to date</Tag>
              )}
            </div>
          ))}
        </div>
        <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 14 }}>
          <button className="btn btn-flux btn-sm" onClick={analyze} disabled={!selApp || analyzing}>
            {analyzing ? '⏳ Analyzing…' : '✦ Analyze Changes'}
          </button>
          <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>
            {selectedApp ? (
              <>
                <span style={{ color: 'var(--text-2)', fontWeight: 'bold' }}>{selectedApp.name}</span> selected — ready to
                compare the local spec against the server.
              </>
            ) : (
              'Select an application to compare its local spec against the latest on the server.'
            )}
          </span>
        </div>
      </Card>

      {/* Card 2: analysis results — empty state, "up to date", or the drift report with diffs + fixes. */}
      <Card
        title="ANALYSIS"
        headerRight={
          <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>
            {!analysis
              ? 'Awaiting analysis'
              : analysis.drift
              ? <span style={{ color: 'var(--orange)' }}>{selectedApp?.name} · {analysis.changes.length} changes detected</span>
              : <span style={{ color: 'var(--accent)' }}>{selectedApp?.name} · up to date</span>}
          </span>
        }
      >
        <div style={{ padding: 16, background: 'var(--bg-2)' }}>
          {error && <div className="warning-box">⚠ {error}</div>}

          {!analysis && !error && (
            <div style={{ textAlign: 'center', color: 'var(--text-dimm)', padding: '40px 20px' }}>
              <div style={{ fontSize: 30, marginBottom: 10 }}>🧬</div>
              <div style={{ fontSize: 12 }}>
                Select an application above and run Analyze to detect added, removed and renamed
                fields between versions.
              </div>
            </div>
          )}

          {analysis && !analysis.drift && (
            <div style={{ textAlign: 'center', color: 'var(--text-dimm)', padding: '40px 20px' }}>
              <div style={{ fontSize: 30, marginBottom: 10 }}>✅</div>
              <div style={{ fontSize: 12, color: 'var(--accent)' }}>Specification is up to date — no drift detected.</div>
              <div style={{ fontSize: 10, marginTop: 6 }}>
                The latest spec fetched from the server matches the baseline. All tests remain valid.
              </div>
            </div>
          )}

          {/* Drift detected: summary tags, side-by-side baseline/latest diffs, and per-change fix actions. */}
          {analysis && analysis.drift && (
            <>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                <Tag tone="g">+{analysis.summary.added} added</Tag>
                <Tag tone="r">−{analysis.summary.removed} removed</Tag>
                <Tag tone="o">{analysis.summary.renamed} renamed</Tag>
                <Tag tone="p">
                  {analysis.summary.testsImpacted} tests impacted · {analysis.summary.datasetsImpacted} datasets impacted
                </Tag>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                <DiffCard title={`${analysis.app} spec · baseline`} tone="r" toneLabel="old" lines={analysis.baseline} />
                <DiffCard title={`${analysis.app} spec · latest`} tone="g" toneLabel="new" lines={analysis.latest} />
              </div>

              <Card
                title="DETECTED CHANGES"
                headerRight={
                  <button className="btn btn-green btn-sm" onClick={healAll}>
                    ✦ Auto-Heal All
                  </button>
                }
                style={{ marginBottom: 14 }}
              >
                <div>
                  {analysis.changes.map((c) => (
                    <div className="ch-row" key={c.id}>
                      <span className={`ch-badge ch-${c.kind}`}>{c.kind.toUpperCase()}</span>
                      <div style={{ flex: 1 }}>
                        {c.kind === 'renamed' ? (
                          <>
                            <span className="ch-old">{c.oldValue}</span>{' '}
                            <span style={{ color: 'var(--text-dim)' }}>→</span> <span className="ch-new">{c.newValue}</span>
                          </>
                        ) : c.kind === 'added' ? (
                          <span className="ch-new">{c.newValue ?? c.field}</span>
                        ) : (
                          <span className="ch-old">{c.oldValue ?? c.field}</span>
                        )}
                        <div className="ch-impact">{c.impact}</div>
                      </div>
                      {c.fixed ? (
                        <button className="btn btn-green btn-sm" disabled>
                          ✓ Healed
                        </button>
                      ) : (
                        <button className="btn btn-ghost btn-sm" onClick={() => fixOne(c)}>
                          {fixLabel(c.kind)}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {healed && (
                <div className="success-box">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>✅</span>
                    <span style={{ fontWeight: 'bold', fontSize: 12 }}>Auto-heal applied</span>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-3)', marginTop: 6, lineHeight: 1.7 }}>
                    Renamed fields updated across impacted test cases and datasets · new assertions added
                    for required fields · removed fields cleaned from payloads.{' '}
                    <span style={{ color: 'var(--accent)' }}>Re-run the suite to confirm.</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Card>
    </>
  )
}

// Renders one spec column (baseline or latest) with added/removed lines highlighted.
function DiffCard({
  title,
  tone,
  toneLabel,
  lines,
}: {
  title: string
  tone: 'r' | 'g'
  toneLabel: string
  lines: DiffLine[]
}) {
  return (
    <Card title={title} headerRight={<Tag tone={tone}>{toneLabel}</Tag>}>
      <div className="diff-col">
        {lines.map((l, i) =>
          l.kind ? (
            <span key={i} className={`diff-${l.kind}`}>
              {l.text}
            </span>
          ) : (
            <span key={i} style={{ display: 'block' }}>
              {l.text}
            </span>
          ),
        )}
      </div>
    </Card>
  )
}
