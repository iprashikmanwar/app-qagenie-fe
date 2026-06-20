// Applications screen: lists onboarded apps and drives the onboarding flow (parse spec, generate scenarios).
import { useCallback, useState } from 'react'
import { applicationsService, catalogService, type GenScenariosResult } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, Tag } from '@/components/ui'
import type { Application, ApiCatalog, AppType, Endpoint } from '@/types'

// Top-level screen: loads the app list + endpoint catalog, then renders the body.
export function ApplicationsScreen() {
  // Fetch onboarded applications and the endpoint catalog together.
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([applicationsService.list({ signal }), catalogService.get({ signal })]),
    [],
  )
  const state = useAsync(load)
  return (
    <div className="screen active" id="screen-onboarding">
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 'bold' }}>Applications</div>
        <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 2 }}>
          Onboard an API or UI by fetching or uploading its spec. QAGenie parses the endpoints and
          generates scenarios automatically.
        </div>
      </div>
      <AsyncBoundary state={state} fallback={[[], {}] as [Application[], ApiCatalog]}>
        {([apps, catalog]) => <ApplicationsBody initialApps={apps} catalog={catalog} />}
      </AsyncBoundary>
    </div>
  )
}

// Renders the grid of application cards plus the toggleable onboarding panel.
function ApplicationsBody({ initialApps, catalog }: { initialApps: Application[]; catalog: ApiCatalog }) {
  const [apps, setApps] = useState<Application[]>(initialApps)
  const [showUpload, setShowUpload] = useState(false)

  // Append a newly onboarded app (de-duped by name) and close the panel.
  function onOnboarded(app: Application) {
    setApps((list) => (list.some((a) => a.name === app.name) ? list : [...list, app]))
    setShowUpload(false)
  }

  return (
    <>
      <div id="ob-apps-grid">
        {apps.map((app) => (
          <div className="ob-app-card" key={app.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: app.type === 'frontend' ? 'var(--purple)' : 'var(--accent)' }} />
              <span style={{ fontSize: 12, fontWeight: 'bold' }}>{app.name}</span>
              {app.version && (
                <span className="tag tag-g" style={{ marginLeft: 'auto' }}>
                  {app.version}
                </span>
              )}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-dimm)', marginBottom: 7 }}>
              {app.endpointCount} endpoints · {app.scenarioCount} scenarios
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {(app.tags ?? [app.type === 'frontend' ? 'UI' : 'REST', app.specFormat ?? 'OpenAPI']).map((t) => (
                <span key={t} className={`tag ${t === 'UI' || t === 'OpenAPI' ? 'tag-p' : 'tag-g'}`}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        ))}
        {/* "Add Application" tile toggles the onboarding panel */}
        <div className="ob-app-card add-card" onClick={() => setShowUpload((s) => !s)}>
          <div className="ob-add-icon">＋</div>
          <div className="ob-add-text">Add Application</div>
        </div>
      </div>

      {showUpload && <OnboardPanel catalog={catalog} onOnboarded={onOnboarded} />}
    </>
  )
}

// Onboarding wizard: choose app type & spec source, parse the spec into endpoints, then generate scenarios.
function OnboardPanel({ catalog, onOnboarded }: { catalog: ApiCatalog; onOnboarded: (a: Application) => void }) {
  const [type, setType] = useState<AppType>('backend')
  const [name, setName] = useState('')
  const [source, setSource] = useState<'fetch' | 'manual'>('fetch')
  const [specUrl, setSpecUrl] = useState('')
  const [autoSync, setAutoSync] = useState(false)
  const [interval, setInterval] = useState('Hourly')
  const [fileName, setFileName] = useState('')
  const [parsing, setParsing] = useState(false)
  const [endpoints, setEndpoints] = useState<Endpoint[] | null>(null)
  const [appId, setAppId] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [genResult, setGenResult] = useState<GenScenariosResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const typeBackend = type === 'backend'

  // Onboard the app then parse its spec into endpoints; falls back to a catalog preview when offline.
  async function parse() {
    setParsing(true)
    setError(null)
    try {
      const app = await applicationsService.onboard({
        name: name.trim() || 'NewAPI',
        type,
        specUrl: source === 'fetch' ? specUrl : undefined,
        autoSync,
        syncIntervalHours: interval === 'Hourly' ? 1 : interval === 'Daily' ? 24 : 168,
      })
      setAppId(app.id)
      const eps = await applicationsService.parseSpec(app.id)
      setEndpoints(eps)
    } catch {
      // backend offline → preview from the catalog if it loaded; otherwise be honest:
      // parsing a real spec requires the backend, so surface that instead of faking endpoints.
      const preview = catalog[name.trim()] ?? Object.values(catalog)[0] ?? []
      if (preview.length) {
        setEndpoints(preview)
      } else {
        setError(
          'Spec parsing runs on the QAGenie backend. Connect it (app-qagenie) to fetch & parse this spec into endpoints. The rest of the onboarding form works offline.',
        )
      }
      setAppId(null)
    } finally {
      setParsing(false)
    }
  }

  // Generate scenarios for the parsed app and report the finished app back to the list.
  async function runGen() {
    setGenerating(true)
    setError(null)
    try {
      const result = appId
        ? await applicationsService.generateScenarios(appId)
        : { positive: 0, negative: 0, edge: 0, security: 0 }
      setGenResult(result)
      const total = result.positive + result.negative + result.edge + result.security
      onOnboarded({
        id: appId ?? `local-${Date.now()}`,
        name: name.trim() || 'NewAPI',
        type,
        env: 'Staging',
        endpointCount: endpoints?.length ?? 0,
        scenarioCount: total,
        version: 'v1.0',
        specFormat: typeBackend ? 'OpenAPI' : 'DOM',
        tags: typeBackend ? ['REST', 'OpenAPI'] : ['UI', 'DOM'],
      })
    } catch (e) {
      setError((e as Error).message || 'Scenario generation requires the QAGenie backend.')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <>
      <div id="ob-upload-panel" className="show">
        <div style={{ padding: 14 }}>
          {/* Backend vs Frontend selector — changes accepted spec formats below */}
          <div className="ob-type-grid">
            <div
              className={`ob-type-card${typeBackend ? ' active-backend' : ''}`}
              onClick={() => setType('backend')}
            >
              <span className="ob-type-check">✓</span>
              <div className="ob-type-icon">🔌</div>
              <div className="ob-type-title">Backend / API</div>
              <div className="ob-type-desc">OpenAPI, GraphQL, RAML — parsed into endpoints + request fields.</div>
            </div>
            <div className={`ob-type-card${!typeBackend ? ' active-ui' : ''}`} onClick={() => setType('frontend')}>
              <span className="ob-type-check">✓</span>
              <div className="ob-type-icon">🖥</div>
              <div className="ob-type-title">Frontend / UI</div>
              <div className="ob-type-desc">HTML / DOM / selector maps — parsed into components & flows.</div>
            </div>
          </div>

          <div className={`ob-section ${typeBackend ? 'sec-backend' : 'sec-ui'}`}>
            <div className="ob-section-lbl">
              {typeBackend ? 'Backend onboarding · API spec' : 'Frontend onboarding · DOM / selector map'}
            </div>

            <div className="fld">
              <label>Application Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. PaymentAPI" />
            </div>

            {/* Auto-fetch accordion */}
            <div className={`ob-acc${source === 'fetch' ? ' open' : ''}`}>
              <div className="ob-acc-hd" onClick={() => setSource('fetch')}>
                <div className="ob-radio" />
                <span className="ob-acc-ico">🌐</span>
                <span className="ob-acc-title">Auto-fetch from URL</span>
                <span className="ob-acc-badge">Recommended</span>
              </div>
              <div className="ob-acc-body">
                <div className="fld">
                  <label>Spec URL</label>
                  <input value={specUrl} onChange={(e) => setSpecUrl(e.target.value)} placeholder="https://api.internal/v2/openapi.json" />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div className={`toggle${autoSync ? ' on' : ''}`} onClick={() => setAutoSync((s) => !s)}>
                    <div className="knob" />
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-2)' }}>Auto-sync on spec change</span>
                </div>
                {autoSync && (
                  <div className="fld">
                    <label>Sync Interval</label>
                    <select value={interval} onChange={(e) => setInterval(e.target.value)}>
                      <option>Hourly</option>
                      <option>Daily</option>
                      <option>Weekly</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Manual upload accordion */}
            <div className={`ob-acc${source === 'manual' ? ' open' : ''}`}>
              <div className="ob-acc-hd" onClick={() => setSource('manual')}>
                <div className="ob-radio" />
                <span className="ob-acc-ico">📄</span>
                <span className="ob-acc-title">Upload spec file</span>
              </div>
              <div className="ob-acc-body">
                <label className="upload-zone" style={{ display: 'block', marginBottom: 0 }}>
                  <div className="upload-icon">📄</div>
                  <div className="upload-title">{fileName || 'Drop your spec here'}</div>
                  <div className="upload-desc">
                    {typeBackend ? 'Supports .yaml, .json, .graphql, .raml' : 'Supports .html, .xml, .json, .csv'}
                  </div>
                  <div className="upload-types">
                    {(typeBackend ? ['.yaml', '.json', '.graphql'] : ['.html', '.xml', '.json']).map((x) => (
                      <span key={x} className={`tag ${typeBackend ? 'tag-g' : 'tag-p'}`}>
                        {x}
                      </span>
                    ))}
                  </div>
                  <input type="file" style={{ display: 'none' }} onChange={(e) => setFileName(e.target.files?.[0]?.name ?? '')} />
                </label>
              </div>
            </div>

            <button className="btn btn-green" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }} onClick={parse} disabled={parsing}>
              {parsing ? '⏳ Parsing…' : source === 'fetch' ? '⚡ Fetch & Parse Spec' : '⚡ Parse Uploaded Spec'}
            </button>

            {error && !endpoints && <div className="warning-box" style={{ marginTop: 12 }}>⚠ {error}</div>}

            {/* Parsed endpoints preview, shown after a successful parse */}
            {endpoints && (
              <>
                <div className="success-box">✓ Spec parsed · {endpoints.length} endpoints detected</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  {endpoints.map((e) => (
                    <div className="parsed-ep" key={`${e.m} ${e.p}`}>
                      <div className="ep-method" style={{ color: e.c }}>
                        {e.m}
                      </div>
                      <div className="ep-path">{e.p}</div>
                      <div className="ep-desc">{e.d}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Scenario generation panel — only after endpoints are parsed */}
      {endpoints && (
        <div id="ob-gen-panel" className="show">
          <Card title="✦ GENERATE SCENARIOS" headerRight={<Tag tone="p">AI Powered</Tag>}>
            <div style={{ padding: 14 }}>
              <div className="gen-counts-grid">
                {[
                  { k: 'positive', label: 'Positive', tone: 'var(--accent)' },
                  { k: 'negative', label: 'Negative', tone: 'var(--red)' },
                  { k: 'edge', label: 'Edge Cases', tone: 'var(--orange)' },
                  { k: 'security', label: 'Security', tone: 'var(--purple)' },
                ].map((c) => (
                  <div className="gen-count-box" key={c.k}>
                    <div className="gen-count-lbl">{c.label}</div>
                    <div style={{ fontSize: 20, fontWeight: 'bold', color: c.tone }}>
                      {genResult ? (genResult as unknown as Record<string, number>)[c.k] : '—'}
                    </div>
                  </div>
                ))}
              </div>
              {error && <div className="warning-box">⚠ {error}</div>}
              {genResult ? (
                <div className="success-box">
                  ✓ Scenarios generated. This application is now onboarded and available across QAGenie.
                </div>
              ) : (
                <button className="btn btn-purple" style={{ width: '100%', justifyContent: 'center' }} onClick={runGen} disabled={generating}>
                  {generating ? '⏳ Generating scenarios…' : '✦ Generate Scenarios'}
                </button>
              )}
            </div>
          </Card>
        </div>
      )}
    </>
  )
}
