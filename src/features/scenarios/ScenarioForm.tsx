// Slide-in form for creating/editing a scenario via AI prompt, manual builder, or Jira import.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { scenariosService, testDataService, type GeneratedScenario } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import type { ApiCatalog, Endpoint, Scenario, ScenarioType } from '@/types'
import { buildManualGherkin, GherkinView, type ManualGherkinInput } from './gherkin'

type Mode = 'picker' | 'prompt' | 'manual' | 'jira'

// Selectable HTTP status options offered per scenario type (positive vs negative).
const MT_STATUS: Record<'positive' | 'negative', string[]> = {
  positive: ['200 OK', '201 Created', '202 Accepted', '204 No Content'],
  negative: [
    '400 Bad Request',
    '401 Unauthorized',
    '403 Forbidden',
    '404 Not Found',
    '409 Conflict',
    '422 Unprocessable Entity',
    '429 Too Many Requests',
  ],
}

interface Validation {
  src: 'Response JSON' | 'Database'
  field: string
  table: string
  column: string
}

interface ScenarioFormProps {
  open: boolean
  catalog: ApiCatalog
  editScenario: Scenario | null
  onClose: () => void
  onAdd: (scs: Scenario[]) => void
  onUpdate: (sc: Scenario) => void
}

// Multi-mode scenario editor; `mode` switches between picker, AI prompt, manual entry, and Jira.
export function ScenarioForm({ open, catalog, editScenario, onClose, onAdd, onUpdate }: ScenarioFormProps) {
  const apps = useMemo(() => Object.keys(catalog), [catalog])
  const [mode, setMode] = useState<Mode>('picker')

  // manual builder state
  const [service, setService] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState<ScenarioType>('positive')
  const [status, setStatus] = useState(MT_STATUS.positive[0])
  const [risk, setRisk] = useState('High')
  const [desc, setDesc] = useState('')
  const [included, setIncluded] = useState<Record<string, boolean>>({})
  const [validations, setValidations] = useState<Validation[]>([])
  const [dataset, setDataset] = useState('-- None --')
  const [gherkin, setGherkin] = useState<ReturnType<typeof buildManualGherkin> | null>(null)
  const [addedMsg, setAddedMsg] = useState(false)

  // load dataset names for the "Link Test Dataset" select
  const loadDatasets = useCallback((signal: AbortSignal) => testDataService.list({ signal }), [])
  const datasetsState = useAsync(loadDatasets, [open])
  const datasetNames = datasetsState.data?.map((d) => d.name) ?? []

  // Endpoints available for the chosen application, and the currently selected endpoint object.
  const endpoints: Endpoint[] = service ? catalog[service] ?? [] : []
  const epObj = endpoints.find((e) => `${e.m} ${e.p}` === endpoint) ?? null

  // reset / prefill whenever the slide-in opens
  useEffect(() => {
    if (!open) return
    setGherkin(null)
    setAddedMsg(false)
    if (editScenario) {
      setMode('manual')
      const svc = editScenario.app === 'product' ? 'ProductCatalogAPI' : 'PaymentAPI'
      setService(svc)
      setEndpoint('')
      setName(editScenario.name)
      setType(editScenario.type)
      setStatus(`${editScenario.statusCode} `)
      setRisk(editScenario.risk)
      setDesc(editScenario.desc)
      setIncluded({})
      setValidations([])
      setDataset('-- None --')
    } else {
      setMode('picker')
      setService('')
      setEndpoint('')
      setName('')
      setType('positive')
      setStatus(MT_STATUS.positive[0])
      setRisk('High')
      setDesc('')
      setIncluded({})
      setValidations([])
      setDataset('-- None --')
    }
  }, [open, editScenario])

  function pickMode(m: Mode) {
    setMode(m)
  }

  function onServiceChange(svc: string) {
    setService(svc)
    setEndpoint('')
    setIncluded({})
    setGherkin(null)
  }
  // Picking an endpoint prefills the name, pre-selects required fields, and seeds a validation row.
  function onEndpointChange(ep: string) {
    setEndpoint(ep)
    setGherkin(null)
    const obj = (service ? catalog[service] ?? [] : []).find((e) => `${e.m} ${e.p}` === ep)
    if (obj) {
      if (!name.trim()) setName(`${ep} — valid request`)
      const inc: Record<string, boolean> = {}
      obj.fields.forEach((f) => (inc[f.n] = f.req))
      setIncluded(inc)
      if (validations.length === 0) addValidation()
    }
  }
  // Switching positive/negative keeps the status valid for the new type.
  function onTypeChange(t: ScenarioType) {
    setType(t)
    const opts = MT_STATUS[t]
    if (!opts.includes(status)) setStatus(opts[0])
  }

  // Add/update/remove rows in the response-validation list.
  function addValidation() {
    setValidations((v) => [...v, { src: 'Response JSON', field: '', table: '', column: '' }])
  }
  function updateValidation(i: number, patch: Partial<Validation>) {
    setValidations((v) => v.map((row, idx) => (idx === i ? { ...row, ...patch } : row)))
  }
  function removeValidation(i: number) {
    setValidations((v) => v.filter((_, idx) => idx !== i))
  }

  // Build a Gherkin preview from the current manual-builder inputs.
  function generateGherkin() {
    if (!endpoint) return
    const input: ManualGherkinInput = {
      service,
      ep: endpoint,
      name,
      type,
      status,
      includedFields: Object.keys(included).filter((k) => included[k]),
      validations,
      dataset,
    }
    setGherkin(buildManualGherkin(input))
    setAddedMsg(false)
  }

  // Assemble a Scenario object from the form state (used by both save and add-to-feature).
  function buildScenario(id: number): Scenario {
    const ep = endpoint ? endpoint.replace('/api', '') : 'POST /payments/charge'
    const appKey = service === 'ProductCatalogAPI' ? 'product' : 'payment'
    const statusCode = parseInt(status, 10) || (type === 'positive' ? 200 : 400)
    return {
      id,
      app: appKey,
      name: name.trim() || `${ep} test`,
      ep,
      type,
      src: 'manual',
      risk: risk as Scenario['risk'],
      statusCode,
      fields: epObj ? epObj.fields.map((f) => f.n).filter((n) => included[n]) : [],
      validate: validations.map((v) => (v.src === 'Database' ? v.column : v.field)).filter(Boolean),
      desc: desc.trim() || `Gherkin scenario for ${service} · ${ep}`,
    }
  }

  // Persist the scenario: update existing or create new, then notify the parent screen.
  async function save() {
    if (!name.trim()) return
    if (editScenario) {
      const updated = buildScenario(editScenario.id)
      try {
        await scenariosService.update(editScenario.id, updated)
      } catch (e) {
        console.warn('update failed (backend offline?)', e)
      }
      onUpdate(updated)
    } else {
      const sc = buildScenario(Date.now())
      try {
        await scenariosService.create(sc)
      } catch (e) {
        console.warn('create failed (backend offline?)', e)
      }
      onAdd([sc])
    }
  }

  // Add the previewed scenario directly to the feature file without leaving the manual builder.
  function addToFeature() {
    setAddedMsg(true)
    const sc = buildScenario(Date.now())
    scenariosService.create(sc).catch((e) => console.warn('create failed (backend offline?)', e))
    onAdd([sc])
  }

  const showSave = mode === 'manual' || mode === 'jira'

  return (
    <div id="sc-form" className={open ? 'open' : ''}>
      <div className="form-hd">
        <button className="btn btn-ghost btn-sm" onClick={() => (mode === 'picker' || editScenario ? onClose() : setMode('picker'))}>
          ← Back
        </button>
        <div className="form-hd-title">{editScenario ? 'Edit Scenario' : 'Add Scenario'}</div>
      </div>

      <div className="form-scroll">
        {mode === 'picker' && (
          <div className="form-sec active">
            <div style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 14, lineHeight: 1.6 }}>
              Choose how you want to create this scenario:
            </div>
            <div id="mode-picker">
              <ModeCard icon="✦" title="AI Prompt" desc="Describe what to test in plain language. AI generates positive and negative scenarios automatically." badge={{ bg: 'rgba(var(--purple-rgb),.25)', color: 'var(--purple)', text: 'AI Powered' }} onClick={() => pickMode('prompt')} />
              <ModeCard icon="✏️" title="Manual Entry" desc="Define endpoint, type, steps and expected results yourself with full control." badge={{ bg: 'rgba(80,80,100,.2)', color: 'var(--text-muted)', text: 'Manual' }} onClick={() => pickMode('manual')} />
              <ModeCard icon="◉" title="From Jira" desc="Import acceptance criteria and bug reports from Jira tickets." badge={{ bg: 'rgba(var(--orange-rgb),.2)', color: 'var(--orange)', text: 'Jira' }} onClick={() => pickMode('jira')} />
            </div>
          </div>
        )}

        {/* AI prompt mode delegates to PromptMode and imports its results */}
        {mode === 'prompt' && <PromptMode apps={apps} onImport={(scs) => onAdd(scs)} />}

        {mode === 'manual' && (
          <div className="form-sec active">
            <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 14 }}>
              {editScenario ? 'Edit Scenario' : 'Manual Entry'}
            </div>
            <div className="row2">
              <div className="fld">
                <label>Application</label>
                <select value={service} onChange={(e) => onServiceChange(e.target.value)}>
                  <option value="">-- Select application --</option>
                  {apps.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Endpoint</label>
                <select value={endpoint} onChange={(e) => onEndpointChange(e.target.value)}>
                  <option value="">-- Select endpoint --</option>
                  {endpoints.map((e) => (
                    <option key={`${e.m} ${e.p}`}>{`${e.m} ${e.p}`}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="fld">
              <label>Scenario Name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Payment with invalid CVV" />
            </div>
            <div className="row3">
              <div className="fld">
                <label>Type</label>
                <select value={type} onChange={(e) => onTypeChange(e.target.value as ScenarioType)}>
                  <option value="positive">Positive</option>
                  <option value="negative">Negative</option>
                </select>
              </div>
              <div className="fld">
                <label>Expected Status</label>
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  {MT_STATUS[type].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Risk Level</label>
                <select value={risk} onChange={(e) => setRisk(e.target.value)}>
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </div>
            </div>
            <div className="fld">
              <label>Description</label>
              <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What does this test verify?" />
            </div>

            {/* Request fields: mandatory locked-on, optional opt-in (shown only once an endpoint is chosen) */}
            {epObj && (
              <div className="fld">
                <label style={{ marginBottom: 8 }}>
                  Request Fields{' '}
                  <span style={{ color: 'var(--text-dim)', textTransform: 'none', letterSpacing: 0 }}>
                    · mandatory pre-selected, optional opt-in · values bound to linked dataset
                  </span>
                </label>
                <div>
                  {epObj.fields.map((f) => {
                    const on = included[f.n]
                    return (
                      <div className="mt-field-row" key={f.n}>
                        <div
                          className={`mt-cb${f.req ? ' locked' : on ? ' on' : ''}`}
                          onClick={() => {
                            if (f.req) return
                            setIncluded((inc) => ({ ...inc, [f.n]: !inc[f.n] }))
                          }}
                        >
                          {f.req || on ? '✓' : ''}
                        </div>
                        <span className="mt-fname">{f.n}</span>
                        <span className="mt-ftype">{f.type}</span>
                        {f.req ? <span className="tag tag-r">required</span> : <span className="tag">optional</span>}
                        <span className="mt-ph">&lt;{f.n}&gt;</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {epObj && (
              <div className="fld">
                <label style={{ marginBottom: 8 }}>
                  Validate Response Fields{' '}
                  <span style={{ color: 'var(--text-dim)', textTransform: 'none', letterSpacing: 0 }}>
                    · expected values bound to linked dataset
                  </span>
                </label>
                <div>
                  {validations.map((v, i) => (
                    <div className="mt-val-row" key={i}>
                      <select className="vsrc" value={v.src} onChange={(e) => updateValidation(i, { src: e.target.value as Validation['src'] })}>
                        <option>Response JSON</option>
                        <option>Database</option>
                      </select>
                      <div className="mt-val-inputs">
                        {v.src === 'Database' ? (
                          <>
                            <input placeholder="table (e.g. payments)" value={v.table} onChange={(e) => updateValidation(i, { table: e.target.value })} style={{ flex: 1 }} />
                            <input placeholder="column (e.g. status)" value={v.column} onChange={(e) => updateValidation(i, { column: e.target.value })} style={{ flex: 1 }} />
                          </>
                        ) : (
                          <input placeholder="field name (e.g. transaction_id)" value={v.field} onChange={(e) => updateValidation(i, { field: e.target.value })} />
                        )}
                      </div>
                      <button className="step-del" onClick={() => removeValidation(i)}>
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <button className="add-step-btn" onClick={addValidation}>
                  + Add Validation
                </button>
              </div>
            )}

            {epObj && (
              <div className="fld">
                <button className="btn btn-purple" style={{ width: '100%', justifyContent: 'center' }} onClick={generateGherkin}>
                  ✦ Generate Gherkin Test Case
                </button>
                {gherkin && (
                  <div>
                    <GherkinView lines={gherkin} />
                    <button className="btn btn-green btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 9 }} onClick={addToFeature}>
                      ＋ Add to Feature File
                    </button>
                    {addedMsg && (
                      <div style={{ fontSize: 10, color: 'var(--accent)', textAlign: 'center', marginTop: 7 }}>
                        ✔ Scenario added to payments.feature
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="fld">
              <label>Link Test Dataset</label>
              <select value={dataset} onChange={(e) => setDataset(e.target.value)}>
                <option>-- None --</option>
                {datasetNames.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {mode === 'jira' && <JiraMode />}
      </div>

      <div className="form-ft">
        <button className="btn btn-ghost" onClick={onClose}>
          ✕ Cancel
        </button>
        {showSave && (
          <button className="btn btn-green" onClick={mode === 'jira' ? onClose : save}>
            {mode === 'jira' ? 'Import from Jira' : 'Save Scenario'}
          </button>
        )}
      </div>
    </div>
  )
}

// Clickable card on the picker screen for choosing a scenario creation mode.
function ModeCard({
  icon,
  title,
  desc,
  badge,
  onClick,
}: {
  icon: string
  title: string
  desc: string
  badge: { bg: string; color: string; text: string }
  onClick: () => void
}) {
  return (
    <div className="mode-card" onClick={onClick}>
      <div className="m-icon">{icon}</div>
      <div className="m-title">{title}</div>
      <div className="m-desc">{desc}</div>
      <span className="m-badge" style={{ background: badge.bg, color: badge.color }}>
        {badge.text}
      </span>
    </div>
  )
}

// AI mode: collects a prompt, asks the backend to generate scenarios, and imports the selected ones.
function PromptMode({ apps, onImport }: { apps: string[]; onImport: (scs: Scenario[]) => void }) {
  const [service, setService] = useState(apps[0] ?? 'PaymentAPI')
  const [endpoint, setEndpoint] = useState('All Features')
  const [description, setDescription] = useState('')
  const [type, setType] = useState('Positive + Negative (Recommended)')
  const [conditions, setConditions] = useState('')
  const [results, setResults] = useState<GeneratedScenario[] | null>(null)
  const [selected, setSelected] = useState<Record<number, boolean>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Call the AI generation endpoint and pre-select all returned scenarios.
  async function generate() {
    setLoading(true)
    setError(null)
    setResults(null)
    try {
      const res = await scenariosService.generate({ service, endpoint, description, type, conditions })
      setResults(res)
      setSelected(Object.fromEntries(res.map((_, i) => [i, true])))
    } catch (e) {
      setError(
        (e as Error).message ||
          'AI generation is unavailable. Connect the QAGenie backend to enable scenario generation.',
      )
    } finally {
      setLoading(false)
    }
  }

  // Import the checked AI scenarios; if the backend is offline, synthesise local stand-ins.
  async function importSelected() {
    if (!results) return
    const picked = results.filter((_, i) => selected[i])
    try {
      const created = await scenariosService.importGenerated(picked)
      onImport(created)
    } catch {
      // best effort if the backend is offline: synthesise local scenarios
      const synthesized: Scenario[] = picked.map((p, i) => ({
        id: Date.now() + i,
        app: service === 'ProductCatalogAPI' ? 'product' : 'payment',
        name: p.name,
        ep: 'POST /payments/charge',
        type: p.type === 'negative' ? 'negative' : 'positive',
        src: 'ai',
        risk: 'High',
        statusCode: p.type === 'negative' ? 400 : 200,
        fields: [],
        validate: [],
        desc: 'AI generated from prompt.',
      }))
      onImport(synthesized)
    }
  }

  return (
    <div className="form-sec active">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 13, fontWeight: 'bold' }}>Generate via AI Prompt</span>
        <span className="ai-chip">Claude</span>
      </div>

      <div
        style={{
          background: 'var(--surface-2)',
          border: '1px solid rgba(var(--purple-rgb),.25)',
          borderRadius: 9,
          overflow: 'hidden',
          marginBottom: 14,
        }}
      >
        <div
          style={{
            padding: '8px 12px',
            background: 'rgba(var(--purple-rgb),.08)',
            borderBottom: '1px solid rgba(var(--purple-rgb),.15)',
            fontSize: 9,
            fontWeight: 'bold',
            color: 'var(--purple)',
            letterSpacing: 1,
            textTransform: 'uppercase',
          }}
        >
          ✦ Prompt Template — fill in the fields below
        </div>
        <div style={{ padding: 14 }}>
          <div className="fld">
            <label>Service / Application</label>
            <select value={service} onChange={(e) => setService(e.target.value)}>
              {apps.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>Feature / Endpoint</label>
            <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="e.g. Make a Payment, or All Features" />
          </div>
          <div className="fld">
            <label>Scenario Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you want to test. e.g. Test making a payment with a valid card, an expired card, and a card with insufficient funds."
            />
          </div>
          <div className="fld" style={{ margin: 0 }}>
            <label>Scenario Type</label>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option>Positive + Negative (Recommended)</option>
              <option>Positive only — happy path</option>
              <option>Negative only — failure &amp; edge cases</option>
              <option>Security &amp; boundary tests</option>
            </select>
          </div>
          <div className="fld" style={{ marginTop: 11, marginBottom: 0 }}>
            <label>
              Any Special Conditions?{' '}
              <span style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--text-dimm)' }}>(optional)</span>
            </label>
            <input value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder="e.g. daily limit is $10,000, currency must be USD or GBP" />
          </div>
        </div>
        <div style={{ padding: '10px 14px', borderTop: '1px solid rgba(var(--purple-rgb),.12)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="tag tag-p">{service} spec</span>
          <span className="tag">OpenAPI 3.0</span>
          <button className="btn btn-purple btn-sm" style={{ marginLeft: 'auto' }} onClick={generate} disabled={loading}>
            {loading ? '⏳ Generating…' : '✦ Generate'}
          </button>
        </div>
      </div>

      {error && <div className="warning-box">⚠ {error}</div>}

      {results && (
        <div id="ai-results" className="show">
          <div className="ai-result-hd">
            <span>✦ {results.length} scenarios generated</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelected(Object.fromEntries(results.map((_, i) => [i, true])))}>
                Select all
              </button>
              <button className="btn btn-green btn-sm" onClick={importSelected}>
                Import Selected
              </button>
            </div>
          </div>
          {results.map((r, i) => (
            <div className="ai-res-item" key={i} onClick={() => setSelected((s) => ({ ...s, [i]: !s[i] }))}>
              <div className={`ai-chk${selected[i] ? ' on' : ''}`}>{selected[i] ? '✓' : ''}</div>
              <span>{r.type === 'negative' ? '❌' : '✅'}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 'bold', marginBottom: 2 }}>{r.name}</div>
                <div style={{ fontSize: 9, color: 'var(--text-dimm)' }}>
                  {r.type} · {r.endpoint}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Jira mode: placeholder UI for importing scenarios from Jira tickets (requires Jira connection).
function JiraMode() {
  return (
    <div className="form-sec active">
      <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 14 }}>Import from Jira</div>
      <div className="row2">
        <div className="fld">
          <label>Project</label>
          <select>
            <option>PAY — Payments</option>
            <option>AUTH — Auth</option>
          </select>
        </div>
        <div className="fld">
          <label>Issue Type</label>
          <select>
            <option>All types</option>
            <option>Bug</option>
            <option>Story</option>
            <option>Task</option>
          </select>
        </div>
      </div>
      <div className="fld">
        <label>Search / Filter</label>
        <input placeholder="label:qa-scenario OR sprint:current" />
      </div>
      <div className="empty-state" style={{ minHeight: 120, border: '1px solid var(--border-2)', borderRadius: 7, marginBottom: 10 }}>
        <div className="empty-icon">◉</div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)', maxWidth: 280, lineHeight: 1.6 }}>
          Connect Jira in Project settings to pull tickets. Matching issues will appear here for
          import.
        </div>
      </div>
      <div className="warning-box">◉ AI will read Jira descriptions and acceptance criteria to auto-generate test steps.</div>
    </div>
  )
}
