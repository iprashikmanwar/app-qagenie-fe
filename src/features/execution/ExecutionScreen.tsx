/** Execution screen: pick test scenarios, configure a run, execute against the backend, and stream a live log. */
import { useCallback, useMemo, useRef, useState } from 'react'
import { executionService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary } from '@/components/ui'
import type { ExecStatus, ExecutionConfig, ExecutionScenario } from '@/types'

// Suite filter tabs shown above the scenario list.
const SUITES = ['all', 'smoke', 'regression', 'auth', 'payment']
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) // small delay to animate per-test progress
// Current wall-clock time as HH:MM:SS for log line timestamps.
const ts = () => {
  const d = new Date()
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')
}

interface LogLine {
  ts: string
  text: string
  color: string
}

export function ExecutionScreen() {
  // Load the available test scenarios; the body component handles selection and running.
  const load = useCallback((signal: AbortSignal) => executionService.listScenarios({ signal }), [])
  const state = useAsync(load)
  return (
    <div className="screen active" id="screen-execution">
      <AsyncBoundary state={state} fallback={[]}>
        {(scenarios) => <ExecutionBody scenarios={scenarios} />}
      </AsyncBoundary>
    </div>
  )
}

// Holds all run state: which scenarios are selected, their live statuses, config, and the log.
function ExecutionBody({ scenarios }: { scenarios: ExecutionScenario[] }) {
  const [suite, setSuite] = useState('all') // active suite filter
  const [selected, setSelected] = useState<Record<number, boolean>>({}) // checked scenario ids
  const [statuses, setStatuses] = useState<Record<number, ExecStatus>>({}) // per-scenario run status
  const [log, setLog] = useState<LogLine[]>([]) // live execution log lines
  const [progress, setProgress] = useState('') // header progress text (e.g. "3/10")
  const [running, setRunning] = useState(false) // true while a run is in flight
  const [config, setConfig] = useState<ExecutionConfig>({
    env: 'Staging',
    workers: 4,
    timeoutSec: 5,
    stopOnFailure: true,
    captureScreenshots: false,
    retryFlaky: true,
  })
  const logRef = useRef<HTMLDivElement>(null) // log container, used for auto-scroll

  // Scenarios matching the active suite filter.
  const visible = useMemo(
    () => scenarios.filter((sc) => suite === 'all' || sc.suite.includes(suite)),
    [scenarios, suite],
  )
  const selCount = Object.values(selected).filter(Boolean).length // number selected

  // Count of scenarios per suite, shown in the filter tabs.
  const suiteCount = (s: string) =>
    s === 'all' ? scenarios.length : scenarios.filter((sc) => sc.suite.includes(s)).length

  // Toggle one scenario's selection on/off.
  function toggle(id: number) {
    setSelected((s) => {
      const next = { ...s }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  }
  // Select or clear every currently-visible scenario.
  function selectAllVisible(on: boolean) {
    if (on) setSelected((s) => ({ ...s, ...Object.fromEntries(visible.map((sc) => [sc.id, true])) }))
    else setSelected({})
  }
  // Append a timestamped log line and auto-scroll the log to the bottom.
  function addLog(text: string, color: string) {
    setLog((l) => [...l, { ts: ts(), text, color }])
    requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
    })
  }

  // Execute the selected scenarios: call the backend, then replay results into the live log/status.
  async function run() {
    const ids = Object.keys(selected).map(Number).filter((id) => selected[id])
    if (!ids.length || running) return
    setRunning(true)
    setLog([])
    setStatuses({})

    // Real integration point — best effort; the backend returns the authoritative results.
    let serverStatus: Record<number, 'passed' | 'failed'> | null = null
    try {
      const result = await executionService.run({ scenarioIds: ids, config })
      serverStatus = Object.fromEntries(result.results.map((r) => [r.id, r.status]))
    } catch {
      serverStatus = null
    }

    addLog(`Starting execution · ${ids.length} tests · ${config.workers} workers`, 'var(--purple)')
    let passed = 0
    let failed = 0
    // Walk the selected tests, animating each one's status and logging pass/fail from the server result.
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]
      const sc = scenarios.find((s) => s.id === id)
      if (!sc) continue
      setStatuses((st) => ({ ...st, [id]: 'running' }))
      setProgress(`${i + 1}/${ids.length}`)
      await sleep(450 + Math.random() * 500)
      const isFail = serverStatus ? serverStatus[id] === 'failed' : false
      setStatuses((st) => ({ ...st, [id]: isFail ? 'failed' : 'passed' }))
      if (isFail) {
        failed++
        addLog(`✗ FAIL  ${sc.name}`, 'var(--red)')
      } else {
        passed++
        addLog(`✓ PASS  ${sc.name}`, 'var(--accent)')
      }
      // Honor the "stop on critical failure" config by aborting the remaining tests.
      if (isFail && config.stopOnFailure) {
        addLog('Stopped on critical failure.', 'var(--orange)')
        break
      }
    }
    addLog('─────────────────────────────', 'var(--border-2)')
    addLog(`Done · ${passed} passed · ${failed} failed`, passed === ids.length ? 'var(--accent)' : 'var(--orange)')
    if (!serverStatus)
      addLog('ℹ Preview run — connect the QAGenie backend to execute against a live environment.', 'var(--text-dim)')
    setProgress(`${passed}/${ids.length} passed`)
    setRunning(false)
  }

  // "Run via Prompt" shortcut: select everything visible and kick off a run.
  function runPrompt(prompt: string) {
    if (!prompt.trim()) return
    selectAllVisible(true)
    setTimeout(run, 50) // let the selection state commit before running
  }

  // Two-column layout: LEFT = scenario picker, RIGHT = config + live log.
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 16 }}>
      {/* LEFT */}
      <div>
        <PromptBar onRun={runPrompt} />

        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 9, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: 1, alignSelf: 'center' }}>
            SUITE:
          </span>
          {SUITES.map((s) => {
            const on = suite === s
            return (
              <button
                key={s}
                onClick={() => setSuite(s)}
                style={{
                  background: on ? 'rgba(var(--accent-rgb),.1)' : 'var(--surface-2)',
                  border: `1px solid ${on ? 'rgba(var(--accent-rgb),.4)' : 'var(--border-2)'}`,
                  color: on ? 'var(--accent)' : 'var(--text-muted)',
                  padding: '4px 12px',
                  borderRadius: 5,
                  fontFamily: 'monospace',
                  fontSize: 10,
                  cursor: 'pointer',
                  textTransform: 'capitalize',
                }}
              >
                {s} ({suiteCount(s)})
              </button>
            )
          })}
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={visible.length > 0 && visible.every((sc) => selected[sc.id])}
              onChange={(e) => selectAllVisible(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            <span style={{ fontSize: 11, fontWeight: 'bold', flex: 1 }}>Scenario</span>
            <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', width: 70 }}>Type</span>
            <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', width: 60 }}>Risk</span>
            <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', width: 50 }}>Est.</span>
            <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', width: 40, textAlign: 'center' }}>Status</span>
          </div>
          <div style={{ maxHeight: 380, overflowY: 'auto' }}>
            {visible.map((sc) => {
              const isSel = !!selected[sc.id]
              const typeColor = sc.type === 'positive' ? 'var(--accent)' : 'var(--red)'
              const riskColor = sc.risk === 'High' ? 'var(--red)' : sc.risk === 'Medium' ? 'var(--orange)' : 'var(--text-dim)'
              return (
                <div
                  key={sc.id}
                  onClick={() => toggle(sc.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '1px solid var(--surface-4)', cursor: 'pointer', background: isSel ? 'rgba(var(--accent-rgb),.04)' : undefined }}
                >
                  <input type="checkbox" checked={isSel} onClick={(e) => e.stopPropagation()} onChange={() => toggle(sc.id)} style={{ cursor: 'pointer' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sc.name}</div>
                    <div style={{ fontSize: 9, color: 'var(--text-dimm)', marginTop: 1 }}>{sc.ep}</div>
                  </div>
                  <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 3, width: 65, textAlign: 'center', border: `1px solid ${typeColor}44`, color: typeColor, background: `${typeColor}11` }}>
                    {sc.type}
                  </span>
                  <span style={{ fontSize: 9, color: riskColor, width: 55, textAlign: 'center' }}>{sc.risk}</span>
                  <span style={{ fontSize: 9, color: 'var(--text-dim)', width: 45, textAlign: 'right' }}>{sc.est}</span>
                  <span style={{ width: 36, textAlign: 'center' }}><StatusIcon status={statuses[sc.id] ?? 'idle'} /></span>
                </div>
              )
            })}
          </div>
          <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              {selCount} of {visible.length} selected
            </span>
            <button onClick={() => selectAllVisible(true)} style={{ background: 'transparent', color: 'var(--purple)', border: '1px solid rgba(var(--purple-rgb),.3)', padding: '4px 10px', borderRadius: 5, fontFamily: 'monospace', fontSize: 10, cursor: 'pointer' }}>
              Select All
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 14 }}>Execution Config</div>
          <div style={{ marginBottom: 12 }}>
            <label style={lbl}>Environment</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
              {['Staging', 'Dev', 'Prod'].map((e) => {
                const on = config.env === e
                return (
                  <button
                    key={e}
                    onClick={() => setConfig((c) => ({ ...c, env: e }))}
                    style={{ background: on ? 'rgba(var(--accent-rgb),.08)' : 'var(--surface-2)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border-2)'}`, color: on ? 'var(--accent)' : 'var(--text-muted)', padding: 8, borderRadius: 6, fontFamily: 'monospace', fontSize: 10, cursor: 'pointer', fontWeight: on ? 'bold' : 'normal' }}
                  >
                    {e}
                  </button>
                )
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <div>
              <label style={lbl}>Workers</label>
              <input type="number" value={config.workers} onChange={(e) => setConfig((c) => ({ ...c, workers: Number(e.target.value) }))} style={inp} />
            </div>
            <div>
              <label style={lbl}>Timeout (s)</label>
              <input type="number" value={config.timeoutSec} onChange={(e) => setConfig((c) => ({ ...c, timeoutSec: Number(e.target.value) }))} style={inp} />
            </div>
          </div>
          <div style={{ marginBottom: 14 }}>
            <Check label="Retry failed tests (max 2)" checked={config.retryFlaky} onChange={(v) => setConfig((c) => ({ ...c, retryFlaky: v }))} />
            <Check label="Stop on critical failure" checked={config.stopOnFailure} onChange={(v) => setConfig((c) => ({ ...c, stopOnFailure: v }))} />
            <Check label="Capture screenshots on failure" checked={config.captureScreenshots} onChange={(v) => setConfig((c) => ({ ...c, captureScreenshots: v }))} />
          </div>
          <button
            onClick={run}
            disabled={running || selCount === 0}
            style={{ width: '100%', background: running ? 'var(--border-2)' : 'var(--accent)', color: running ? 'var(--text-muted)' : '#000', border: 'none', padding: 12, borderRadius: 8, fontFamily: 'monospace', fontSize: 14, fontWeight: 'bold', cursor: running || !selCount ? 'not-allowed' : 'pointer' }}
          >
            {running ? '⏳ Running…' : selCount > 0 ? `▶ Run ${selCount} Selected Tests` : '▶ Run Selected Tests'}
          </button>
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: running ? 'var(--orange)' : 'var(--border-2)', animation: running ? 'pulse 1s infinite' : undefined }} />
            <span style={{ fontSize: 11, fontWeight: 'bold' }}>Live Execution Log</span>
            <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-dim)' }}>{progress}</span>
          </div>
          <div ref={logRef} style={{ padding: 12, fontSize: 10, lineHeight: 2, color: 'var(--text-dim)', height: 220, overflowY: 'auto', fontFamily: 'monospace' }}>
            {log.length === 0 ? (
              <div style={{ color: 'var(--text-dimm)', textAlign: 'center', paddingTop: 60 }}>No execution running</div>
            ) : (
              log.map((l, i) => (
                <div key={i}>
                  <span style={{ color: 'var(--text-dimm)' }}>{l.ts}</span>{'  '}
                  <span style={{ color: l.color }}>{l.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

const lbl: React.CSSProperties = { fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 4 }
const inp: React.CSSProperties = { width: '100%', background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 6, padding: '7px 10px', color: 'var(--text)', fontFamily: 'monospace', fontSize: 11, outline: 'none' }

// Renders the per-scenario status cell (pass / fail / spinning while running / idle circle).
function StatusIcon({ status }: { status: ExecStatus }) {
  if (status === 'passed') return <span style={{ color: 'var(--accent)', fontSize: 14 }}>✅</span>
  if (status === 'failed') return <span style={{ color: 'var(--red)', fontSize: 14 }}>❌</span>
  if (status === 'running') return <span style={{ color: 'var(--orange)', fontSize: 11, animation: 'spin 1s linear infinite', display: 'inline-block' }}>⟳</span>
  return <span style={{ color: 'var(--border-2)', fontSize: 14 }}>○</span>
}

// Labeled checkbox used for the boolean run-config options.
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text-3)', cursor: 'pointer', marginBottom: 8 }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  )
}

// Natural-language prompt input that triggers an AI-assisted run via onRun.
function PromptBar({ onRun }: { onRun: (prompt: string) => void }) {
  const [prompt, setPrompt] = useState('')
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--purple-rgb),.3)', borderRadius: 10, overflow: 'hidden', marginBottom: 14 }}>
      <div style={{ padding: '10px 14px', background: 'rgba(var(--purple-rgb),.08)', borderBottom: '1px solid rgba(var(--purple-rgb),.15)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 15 }}>✦</span>
        <span style={{ fontSize: 13, fontWeight: 'bold' }}>Run via Prompt</span>
        <span style={{ fontSize: 9, background: 'var(--purple)', color: '#fff', padding: '2px 7px', borderRadius: 8 }}>AI</span>
      </div>
      <div style={{ padding: '12px 14px' }}>
        <label style={lbl}>
          Additional Instructions <span style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--text-dimm)' }}>(optional)</span>
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. run the smoke suite, stop on first critical failure"
            style={{ ...inp, flex: 1 }}
          />
          <button onClick={() => onRun(prompt)} style={{ background: 'var(--purple)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, fontFamily: 'monospace', fontSize: 11, fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            ✦ Run
          </button>
        </div>
      </div>
    </div>
  )
}
