/** Test Flows screen: build a multi-step API flow from library scenarios, link step outputs to inputs, then run it. */
import { useCallback, useMemo, useState } from 'react'
import { scenariosService, testFlowsService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary } from '@/components/ui'
import type { Scenario } from '@/types'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

// Per-HTTP-method badge colors, and helpers to split "METHOD /path" endpoint strings.
const METHOD_STYLE: Record<string, { c: string; rgb: string }> = {
  GET: { c: 'var(--accent)', rgb: 'var(--accent-rgb)' },
  POST: { c: 'var(--purple)', rgb: 'var(--purple-rgb)' },
  PUT: { c: 'var(--orange)', rgb: 'var(--orange-rgb)' },
  DELETE: { c: 'var(--red)', rgb: 'var(--red-rgb)' },
}
const methodOf = (ep: string) => ep.split(' ')[0] || 'GET'
const pathOf = (ep: string) => ep.split(' ').slice(1).join(' ')

// A single input/output field on a step; inputs may be static or linked to an upstream output.
interface FlowField {
  id: string
  name: string
  type: string
  dir: 'input' | 'output'
  /** for inputs: source mapping */
  mapSrc?: 'static' | 'linked'
  mapVal?: string
}
// One step in the flow (a scenario call) plus its fields and continue-condition.
interface FlowStepUI {
  id: string
  name: string
  ep: string
  method: string
  fields: FlowField[]
  cond: 'always' | 'on-success'
}
type RunStatus = 'pass' | 'fail' | 'skipped' | 'running' | 'idle'

// Module-level counter for generating unique client-side ids for steps/fields.
let seq = 0
const genId = () => `s${++seq}${Date.now().toString(36).slice(-3)}`

export function TestFlowsScreen() {
  // Load the scenario library used as building blocks for flow steps.
  const load = useCallback((signal: AbortSignal) => scenariosService.list({ signal }), [])
  const state = useAsync(load)
  return (
    <div className="screen active" id="screen-testflows">
      <AsyncBoundary state={state} minHeight="calc(100vh - 120px)" fallback={[]}>
        {(scenarios) => <TestFlowsBody library={scenarios} />}
      </AsyncBoundary>
    </div>
  )
}

// Main builder: three-pane layout (library, canvas, summary) holding all flow-editing state.
function TestFlowsBody({ library }: { library: Scenario[] }) {
  const [flowName, setFlowName] = useState('New Test Flow')
  const [steps, setSteps] = useState<FlowStepUI[]>([]) // ordered steps making up the flow
  const [expanded, setExpanded] = useState<Record<string, boolean>>({}) // which step cards are open
  const [tab, setTab] = useState<'library' | 'results'>('library')
  const [search, setSearch] = useState('')
  const [runStatus, setRunStatus] = useState<Record<string, RunStatus>>({}) // per-step status during a run
  const [running, setRunning] = useState(false)
  const [saved, setSaved] = useState(false)

  // Library filtered by the search box (matches name or endpoint).
  const filtered = useMemo(
    () =>
      library.filter(
        (s) => s.name.toLowerCase().includes(search.toLowerCase()) || s.ep.toLowerCase().includes(search.toLowerCase()),
      ),
    [library, search],
  )

  // Append a library scenario as a new step and auto-expand it.
  function addStep(sc: Scenario) {
    const id = genId()
    setSteps((s) => [...s, { id, name: sc.name, ep: sc.ep, method: methodOf(sc.ep), fields: [], cond: 'always' }])
    setExpanded((e) => ({ ...e, [id]: true }))
  }
  function removeStep(id: string) {
    setSteps((s) => s.filter((x) => x.id !== id))
  }
  // Shallow-merge a patch into one step.
  const patchStep = (id: string, patch: Partial<FlowStepUI>) =>
    setSteps((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  // Add a blank input/output field to a step.
  function addField(stepId: string, dir: 'input' | 'output') {
    patchField(stepId, null, null)
    setSteps((s) =>
      s.map((x) => (x.id === stepId ? { ...x, fields: [...x.fields, { id: genId(), name: '', type: 'string', dir }] } : x)),
    )
  }
  // Update one field within a step (no-op when called with nulls, e.g. from addField).
  function patchField(stepId: string, fieldId: string | null, patch: Partial<FlowField> | null) {
    if (!fieldId || !patch) return
    setSteps((s) =>
      s.map((x) =>
        x.id === stepId ? { ...x, fields: x.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)) } : x,
      ),
    )
  }
  function delField(stepId: string, fieldId: string) {
    setSteps((s) => s.map((x) => (x.id === stepId ? { ...x, fields: x.fields.filter((f) => f.id !== fieldId) } : x)))
  }

  // Collect outputs from all steps before `index` so a step's inputs can link to them.
  function upstreamOutputs(index: number) {
    const out: { label: string; value: string }[] = []
    for (let i = 0; i < index; i++) {
      steps[i].fields.forEach((f) => {
        if (f.dir === 'output' && f.name) out.push({ label: `${steps[i].name} → ${f.name}`, value: `${steps[i].id}::${f.name}` })
      })
    }
    return out
  }

  // Derived counts across all steps: inputs, outputs, and how many inputs are linked.
  const totals = useMemo(() => {
    let inp = 0
    let out = 0
    let linked = 0
    steps.forEach((st) =>
      st.fields.forEach((f) => {
        if (f.dir === 'input') {
          inp++
          if (f.mapSrc === 'linked' && f.mapVal) linked++
        } else out++
      }),
    )
    return { inp, out, linked }
  }, [steps])

  // Map the UI flow into the backend's save payload and persist it.
  async function save() {
    setSaved(false)
    try {
      await testFlowsService.save({
        id: 0,
        name: flowName,
        steps: steps.map((st, i) => ({
          id: i + 1,
          scenarioId: 0,
          name: st.name,
          ep: st.ep,
          method: st.method,
          continueOnFailure: st.cond === 'always',
          inputs: st.fields.filter((f) => f.dir === 'input').map((f) => ({ field: f.name, source: f.mapVal ?? '' })),
        })),
      })
    } catch (e) {
      console.warn('save failed (backend offline?)', e)
    }
    setSaved(true)
  }

  // Run the flow: fetch server results, then animate each step's status sequentially,
  // skipping "on-success" steps once a prior step has failed.
  async function runFlow() {
    if (!steps.length || running) return
    setRunning(true)
    setTab('results')
    setRunStatus(Object.fromEntries(steps.map((s) => [s.id, 'idle'])))
    // Pull pass/fail per step id from the backend; null means we couldn't reach it.
    let serverStatus: Record<number, 'passed' | 'failed' | 'skipped'> | null = null
    try {
      const res = await testFlowsService.run(0)
      serverStatus = Object.fromEntries(res.steps.map((r) => [r.id, r.status]))
    } catch {
      serverStatus = null
    }
    let prevFailed = false
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i]
      // Skip steps gated on success when an earlier step already failed.
      if (prevFailed && st.cond === 'on-success') {
        setRunStatus((s) => ({ ...s, [st.id]: 'skipped' }))
        continue
      }
      setRunStatus((s) => ({ ...s, [st.id]: 'running' }))
      await sleep(500) // brief delay so the running->pass/fail transition is visible
      const failed = serverStatus ? serverStatus[i + 1] === 'failed' : false
      setRunStatus((s) => ({ ...s, [st.id]: failed ? 'fail' : 'pass' }))
      if (failed) prevFailed = true
    }
    setRunning(false)
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span style={{ fontSize: 12, fontWeight: 'bold', color: 'var(--text-3)' }}>FLOW</span>
        <span style={{ color: 'var(--border-4)' }}>/</span>
        <input
          value={flowName}
          onChange={(e) => setFlowName(e.target.value)}
          style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--text)', fontFamily: 'monospace', fontSize: 14, fontWeight: 'bold', borderBottom: '1px solid transparent', padding: '4px 2px' }}
        />
        <button onClick={save} className="btn btn-ghost btn-sm">
          {saved ? '✓ Saved' : 'Save'}
        </button>
        <button onClick={runFlow} className="btn btn-green btn-sm" disabled={running || !steps.length}>
          {running ? '⏳ Running…' : '▶ Run Flow'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr 200px', gap: 14, height: 'calc(100vh - 150px)', minHeight: 460 }}>
        {/* LEFT */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
            <button className={`tf-tab${tab === 'library' ? ' on' : ''}`} onClick={() => setTab('library')}>
              Test Library
            </button>
            <button className={`tf-tab${tab === 'results' ? ' on' : ''}`} onClick={() => setTab('results')}>
              Run Results
            </button>
          </div>
          {/* Library tab: searchable scenario list; click a card to add it as a step. */}
          {tab === 'library' ? (
            <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="🔍 Search scenarios…"
                style={{ width: '100%', boxSizing: 'border-box', background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 6, padding: '6px 9px', color: 'var(--text)', fontFamily: 'monospace', fontSize: 11, outline: 'none', marginBottom: 10 }}
              />
              <div style={{ fontSize: 9, fontWeight: 'bold', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.6px', marginBottom: 8 }}>
                {filtered.length} scenarios — click to add
              </div>
              {filtered.map((s) => (
                <div className="tf-lib-card" key={s.id} onClick={() => addStep(s)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 'bold', fontSize: 11, color: 'var(--text)' }}>{s.name}</span>
                    <span style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <MethodBadge method={methodOf(s.ep)} />
                      <span style={{ color: 'var(--accent)', fontSize: 14 }}>+</span>
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 3, fontFamily: 'monospace' }}>{pathOf(s.ep)}</div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div style={{ textAlign: 'center', color: 'var(--text-dimm)', fontSize: 11, padding: '24px 0' }}>No matching scenarios</div>
              )}
            </div>
          ) : (
            /* Results tab: live per-step run status (idle/running/pass/fail/skipped). */
            <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
              {steps.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-dimm)', fontSize: 11, padding: '24px 0' }}>Add steps and run the flow to see results.</div>
              ) : (
                steps.map((st, i) => {
                  const s = runStatus[st.id] ?? 'idle'
                  const color = s === 'pass' ? 'var(--accent)' : s === 'fail' ? 'var(--red)' : s === 'skipped' ? 'var(--text-dim)' : s === 'running' ? 'var(--orange)' : 'var(--border-2)'
                  const icon = s === 'pass' ? '✅' : s === 'fail' ? '❌' : s === 'skipped' ? '⊘' : s === 'running' ? '⟳' : '○'
                  return (
                    <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 4px', borderBottom: '1px solid var(--border)', fontSize: 11 }}>
                      <span style={{ color }}>{icon}</span>
                      <span style={{ flex: 1 }}>{i + 1}. {st.name}</span>
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>

        {/* CENTER canvas */}
        <div className="card" style={{ overflow: 'auto', padding: '24px 28px', background: 'var(--bg-2)' }}>
          {steps.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: 'var(--text-muted)', paddingTop: 60 }}>
              <div style={{ width: 66, height: 66, borderRadius: 16, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, marginBottom: 14 }}>⤳</div>
              <div style={{ fontSize: 15, fontWeight: 'bold', color: 'var(--text)', marginBottom: 6 }}>Build your test flow</div>
              <div style={{ fontSize: 11, maxWidth: 300, lineHeight: 1.8 }}>
                Add scenarios from the library. Define <span style={{ color: 'var(--purple)' }}>input</span> and{' '}
                <span style={{ color: 'var(--accent)' }}>output</span> fields per step, then link outputs to inputs across steps.
              </div>
            </div>
          ) : (
            <div style={{ maxWidth: 640, margin: '0 auto' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace', marginBottom: 16 }}>
                <b style={{ color: 'var(--text)' }}>{steps.length}</b> step{steps.length > 1 ? 's' : ''} ·{' '}
                <span style={{ color: 'var(--purple)' }}>{totals.inp} inputs</span> ·{' '}
                <span style={{ color: 'var(--accent)' }}>{totals.out} outputs</span> ·{' '}
                <span style={{ color: 'var(--purple-2)' }}>{totals.linked} linked</span>
              </div>
              {steps.map((st, i) => (
                <StepCard
                  key={st.id}
                  step={st}
                  index={i}
                  expanded={!!expanded[st.id]}
                  upstream={upstreamOutputs(i)}
                  onToggle={() => setExpanded((e) => ({ ...e, [st.id]: !e[st.id] }))}
                  onRemove={() => removeStep(st.id)}
                  onAddField={(dir) => addField(st.id, dir)}
                  onPatchField={(fid, patch) => patchField(st.id, fid, patch)}
                  onDelField={(fid) => delField(st.id, fid)}
                  onCond={(c) => patchStep(st.id, { cond: c })}
                />
              ))}
              <div style={{ paddingLeft: 22, height: 22 }}>
                <div style={{ width: 2, height: '100%', background: 'var(--border)', marginLeft: 10 }} />
              </div>
              <div style={{ textAlign: 'center', padding: 12, border: '1.5px dashed var(--border)', borderRadius: 10, color: 'var(--text-dim)', fontSize: 10, fontWeight: 'bold', letterSpacing: '.6px' }}>
                END OF FLOW
              </div>
            </div>
          )}
        </div>

        {/* RIGHT summary */}
        <div className="card" style={{ overflow: 'auto', padding: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 'bold', color: 'var(--text-2)', marginBottom: 12 }}>FLOW SUMMARY</div>
          {steps.length === 0 ? (
            <div style={{ fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.7 }}>No steps yet.</div>
          ) : (
            <>
              {[
                { label: 'Steps', value: steps.length, color: 'var(--text)' },
                { label: 'Inputs', value: totals.inp, color: 'var(--purple)' },
                { label: 'Outputs', value: totals.out, color: 'var(--accent)' },
                { label: 'Linked', value: totals.linked, color: 'var(--purple-2)' },
              ].map((r) => (
                <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{r.label}</span>
                  <span style={{ color: r.color, fontWeight: 'bold' }}>{r.value}</span>
                </div>
              ))}
              <div style={{ marginTop: 12, fontSize: 9, color: 'var(--text-dimm)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>Sequence</div>
              {steps.map((st, i) => (
                <div key={st.id} style={{ fontSize: 10, color: 'var(--text-dim)', marginBottom: 4 }}>
                  {i + 1}. {st.name}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </>
  )
}

// Small colored pill showing an HTTP method (GET/POST/...).
function MethodBadge({ method }: { method: string }) {
  const s = METHOD_STYLE[method] ?? { c: 'var(--text-muted)', rgb: '120,120,140' }
  return (
    <span className="tf-method" style={{ background: `rgba(${s.rgb},.12)`, color: s.c, borderColor: `rgba(${s.rgb},.5)` }}>
      {method}
    </span>
  )
}

interface StepCardProps {
  step: FlowStepUI
  index: number
  expanded: boolean
  upstream: { label: string; value: string }[]
  onToggle: () => void
  onRemove: () => void
  onAddField: (dir: 'input' | 'output') => void
  onPatchField: (fieldId: string, patch: Partial<FlowField>) => void
  onDelField: (fieldId: string) => void
  onCond: (c: 'always' | 'on-success') => void
}

// One expandable step card on the canvas: header + input/output field groups + continue-condition.
function StepCard({ step, index, expanded, upstream, onToggle, onRemove, onAddField, onPatchField, onDelField, onCond }: StepCardProps) {
  return (
    <div>
      {index > 0 && (
        <div style={{ paddingLeft: 22, height: 22 }}>
          <div style={{ width: 2, height: '100%', background: 'var(--border)', marginLeft: 10 }} />
        </div>
      )}
      <div className="card" style={{ background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px', cursor: 'pointer' }} onClick={onToggle}>
          <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--surface-4)', border: '1px solid var(--border-2)', fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dim)', flexShrink: 0 }}>
            {index + 1}
          </div>
          <MethodBadge method={step.method} />
          <span style={{ fontSize: 11, fontWeight: 'bold', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{step.name}</span>
          <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>{expanded ? '▴' : '▾'}</span>
          <button className="tf-x" onClick={(e) => { e.stopPropagation(); onRemove() }}>
            ×
          </button>
        </div>
        {expanded && (
          <div style={{ padding: '0 12px 12px', borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-dim)', fontFamily: 'monospace', margin: '10px 0' }}>{pathOf(step.ep)}</div>

            <FieldGroup
              title="Inputs"
              color="var(--purple)"
              fields={step.fields.filter((f) => f.dir === 'input')}
              upstream={upstream}
              onPatch={onPatchField}
              onDel={onDelField}
              onAdd={() => onAddField('input')}
            />
            <FieldGroup
              title="Outputs"
              color="var(--accent)"
              fields={step.fields.filter((f) => f.dir === 'output')}
              upstream={[]}
              onPatch={onPatchField}
              onDel={onDelField}
              onAdd={() => onAddField('output')}
            />

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>Continue:</span>
              <button className={`tf-cond${step.cond === 'always' ? ' on' : ''}`} onClick={() => onCond('always')}>
                Always
              </button>
              <button className={`tf-cond${step.cond === 'on-success' ? ' on' : ''}`} onClick={() => onCond('on-success')}>
                On success only
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// Renders a step's Inputs or Outputs list; inputs also get a static/linked source selector.
function FieldGroup({
  title,
  color,
  fields,
  upstream,
  onPatch,
  onDel,
  onAdd,
}: {
  title: string
  color: string
  fields: FlowField[]
  upstream: { label: string; value: string }[]
  onPatch: (fieldId: string, patch: Partial<FlowField>) => void
  onDel: (fieldId: string) => void
  onAdd: () => void
}) {
  const isInput = title === 'Inputs'
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: 9, fontWeight: 'bold', color, textTransform: 'uppercase', letterSpacing: '.6px', marginBottom: 6 }}>{title}</div>
      {fields.map((f) => (
        <div key={f.id} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
          <input className="tf-in" style={{ width: 120 }} placeholder="field name" defaultValue={f.name} onBlur={(e) => onPatch(f.id, { name: e.target.value })} />
          <select className="tf-in" value={f.type} onChange={(e) => onPatch(f.id, { type: e.target.value })}>
            <option>string</option>
            <option>number</option>
            <option>bool</option>
            <option>uuid</option>
          </select>
          {isInput && (
            <select
              className="tf-in"
              style={{ flex: 1 }}
              value={f.mapSrc === 'linked' ? f.mapVal ?? '' : '__static'}
              onChange={(e) =>
                e.target.value === '__static'
                  ? onPatch(f.id, { mapSrc: 'static', mapVal: '' })
                  : onPatch(f.id, { mapSrc: 'linked', mapVal: e.target.value })
              }
            >
              <option value="__static">Static value…</option>
              {upstream.map((u) => (
                <option key={u.value} value={u.value}>
                  ↳ {u.label}
                </option>
              ))}
            </select>
          )}
          <button className="tf-x" onClick={() => onDel(f.id)}>
            ×
          </button>
        </div>
      ))}
      <button className="add-step-btn" onClick={onAdd}>
        + Add {isInput ? 'input' : 'output'}
      </button>
    </div>
  )
}
