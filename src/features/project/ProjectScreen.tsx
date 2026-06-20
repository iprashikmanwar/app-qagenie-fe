/** Project Setup screen: edit project identity, spec sources, certificates and DB connection, then save. */
import { useCallback, useEffect, useState } from 'react'
import { projectService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, Tag } from '@/components/ui'
import { EMPTY_PROJECT, type ProjectSettings } from '@/types'

// Connection types that can be test-pinged, with their display labels.
type ConnKey = 'spec' | 'jira' | 'confluence' | 'db'
const CONN_LABEL: Record<ConnKey, string> = {
  spec: 'Spec URL',
  jira: 'Jira',
  confluence: 'Confluence',
  db: 'Database',
}

export function ProjectScreen() {
  // Fetch the saved project settings to populate the form.
  const load = useCallback((signal: AbortSignal) => projectService.get({ signal }), [])
  const state = useAsync(load)

  return (
    <div className="screen active" id="screen-project">
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 16, fontWeight: 'bold', color: 'var(--text)', marginBottom: 4 }}>
          Project Setup
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
          Configure your project identity, credentials, and integrations in one place.
        </div>
      </div>
      <AsyncBoundary state={state} fallback={EMPTY_PROJECT}>
        {(data) => <ProjectForm initial={data} />}
      </AsyncBoundary>
    </div>
  )
}

// The controlled form: one big settings object plus connection-test / save feedback flags.
function ProjectForm({ initial }: { initial: ProjectSettings }) {
  const [form, setForm] = useState<ProjectSettings>({ ...EMPTY_PROJECT, ...initial })
  const [connResult, setConnResult] = useState<string | null>(null) // last connection-test message
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  // Reset the form when fresh settings load in.
  useEffect(() => setForm({ ...EMPTY_PROJECT, ...initial }), [initial])

  // Field updaters: top-level, nested specSources, and nested database.
  const set = <K extends keyof ProjectSettings>(key: K, value: ProjectSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const setSpec = (key: keyof ProjectSettings['specSources'], value: string) =>
    setForm((f) => ({ ...f, specSources: { ...f.specSources, [key]: value } }))
  const setDb = (key: keyof ProjectSettings['database'], value: string) =>
    setForm((f) => ({ ...f, database: { ...f.database, [key]: value } }))

  // Ping a connection (spec/jira/confluence/db) and surface the result message.
  async function testConn(type: ConnKey) {
    setConnResult(null)
    try {
      const res = await projectService.testConnection(type)
      setConnResult(
        res.ok
          ? `✅ ${CONN_LABEL[type]} connection verified successfully`
          : `⚠️ ${CONN_LABEL[type]} connection failed${res.detail ? ` — ${res.detail}` : ''}`,
      )
    } catch (err) {
      setConnResult(`⚠️ ${CONN_LABEL[type]} connection failed — ${(err as Error).message}`)
    }
  }

  // Persist the whole settings object; show the success banner on completion.
  async function save() {
    setSaving(true)
    setSaved(false)
    try {
      await projectService.save(form)
      setSaved(true)
    } catch {
      /* surfaced via disabled state; keep form intact */
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {/* Basic project identity: name, NAR id, key, environment, description. */}
      <Card title="◫ PROJECT IDENTITY" style={{ marginBottom: 14 }}>
        <div style={{ padding: 16 }}>
          <div className="row2">
            <div className="fld">
              <label>Project Name *</label>
              <input
                placeholder="e.g. Payments Platform QA"
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
              />
            </div>
            <div className="fld">
              <label>NAR ID *</label>
              <input
                placeholder="e.g. NAR-290147"
                value={form.narId}
                onChange={(e) => set('narId', e.target.value)}
              />
            </div>
          </div>
          <div className="row2">
            <div className="fld">
              <label>Project Key (auto)</label>
              <input
                value={form.projectKey}
                onChange={(e) => set('projectKey', e.target.value)}
                style={{ color: 'var(--accent)' }}
              />
            </div>
            <div className="fld">
              <label>Environment</label>
              <select value={form.environment} onChange={(e) => set('environment', e.target.value)}>
                <option>Staging</option>
                <option>Dev</option>
                <option>Production</option>
              </select>
            </div>
          </div>
          <div className="fld">
            <label>Description</label>
            <textarea
              rows={2}
              placeholder="Brief description of this project's scope and purpose…"
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Swagger/Confluence/Jira URLs plus per-source "Test Connection" buttons. */}
      <Card title="📄 SPECIFICATION SOURCES" style={{ marginBottom: 14 }}>
        <div style={{ padding: 16 }}>
          <div className="row2">
            <div className="fld">
              <label>Swagger / OpenAPI URL</label>
              <input
                placeholder="https://api.internal/v2/swagger.json"
                value={form.specSources.swaggerUrl}
                onChange={(e) => setSpec('swaggerUrl', e.target.value)}
              />
            </div>
            <div className="fld">
              <label>Confluence Space URL</label>
              <input
                placeholder="https://confluence.acme.com/display/PAY"
                value={form.specSources.confluenceUrl}
                onChange={(e) => setSpec('confluenceUrl', e.target.value)}
              />
            </div>
          </div>
          <div className="fld">
            <label>Jira Project URL</label>
            <input
              placeholder="https://jira.acme.com/projects/PAY"
              value={form.specSources.jiraUrl}
              onChange={(e) => setSpec('jiraUrl', e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => testConn('spec')}>
              ⚡ Test Spec Connection
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => testConn('jira')}>
              ⚡ Test Jira Connection
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => testConn('confluence')}>
              ⚡ Test Confluence Connection
            </button>
          </div>
          {connResult && (
            <div className="success-box" style={{ marginTop: 10 }}>
              {connResult}
            </div>
          )}
        </div>
      </Card>

      {/* Keystore + truststore upload/password/alias, one CertBlock each. */}
      <Card
        title="🔐 SECURITY CERTIFICATES"
        headerRight={<Tag tone="o">Per Environment</Tag>}
        style={{ marginBottom: 14 }}
      >
        <div style={{ padding: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <CertBlock
              tone="var(--accent)"
              label="Keystore"
              dropIcon="📁"
              dropHint="Drop .jks / .p12 / .pfx here"
              fileName={form.keystore.fileName}
              onFile={(n) => setForm((f) => ({ ...f, keystore: { ...f.keystore, fileName: n } }))}
              passwordValue={form.keystore.password}
              onPassword={(v) =>
                setForm((f) => ({ ...f, keystore: { ...f.keystore, password: v } }))
              }
              thirdLabel="Key Alias"
              thirdPlaceholder="e.g. payment-service-key"
              thirdValue={form.keystore.alias}
              onThird={(v) => setForm((f) => ({ ...f, keystore: { ...f.keystore, alias: v } }))}
            />
            <CertBlock
              tone="var(--purple)"
              label="Truststore"
              dropIcon="🔒"
              dropHint="Drop .jks / .p12 / .pem here"
              fileName={form.truststore.fileName}
              onFile={(n) =>
                setForm((f) => ({ ...f, truststore: { ...f.truststore, fileName: n } }))
              }
              passwordValue={form.truststore.password}
              onPassword={(v) =>
                setForm((f) => ({ ...f, truststore: { ...f.truststore, password: v } }))
              }
              thirdLabel="Certificate Path"
              thirdPlaceholder="e.g. /certs/truststore.jks"
              thirdValue={form.truststore.certPath}
              onThird={(v) =>
                setForm((f) => ({ ...f, truststore: { ...f.truststore, certPath: v } }))
              }
            />
          </div>
        </div>
      </Card>

      {/* Database connection details with a "Test DB Connection" button. */}
      <Card title="🗄️ DATABASE CONNECTION" style={{ marginBottom: 14 }}>
        <div style={{ padding: 16 }}>
          <div className="row3">
            <div className="fld">
              <label>DB Type</label>
              <select value={form.database.type} onChange={(e) => setDb('type', e.target.value)}>
                <option>PostgreSQL</option>
                <option>MySQL</option>
                <option>Oracle</option>
                <option>MSSQL</option>
                <option>MongoDB</option>
              </select>
            </div>
            <div className="fld">
              <label>Host *</label>
              <input
                placeholder="db.internal.acme.com"
                value={form.database.host}
                onChange={(e) => setDb('host', e.target.value)}
              />
            </div>
            <div className="fld">
              <label>Port</label>
              <input
                placeholder="5432"
                value={form.database.port}
                onChange={(e) => setDb('port', e.target.value)}
              />
            </div>
          </div>
          <div className="row3">
            <div className="fld">
              <label>Database Name *</label>
              <input
                placeholder="payments_db"
                value={form.database.name}
                onChange={(e) => setDb('name', e.target.value)}
              />
            </div>
            <div className="fld">
              <label>Username *</label>
              <input
                placeholder="qa_user"
                value={form.database.username}
                onChange={(e) => setDb('username', e.target.value)}
              />
            </div>
            <div className="fld">
              <label>Password *</label>
              <input
                type="password"
                placeholder="••••••••"
                value={form.database.password}
                onChange={(e) => setDb('password', e.target.value)}
              />
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => testConn('db')}>
            ⚡ Test DB Connection
          </button>
        </div>
      </Card>

      {/* Reset reverts to the last-loaded values; Save persists the form. */}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={() => setForm({ ...EMPTY_PROJECT, ...initial })}>
          Reset
        </button>
        <button className="btn btn-green" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : '✓ Save Project'}
        </button>
      </div>
      {saved && (
        <div className="success-box" style={{ marginTop: 12 }}>
          ✅ Project saved. Credentials encrypted and stored securely.
        </div>
      )}
    </>
  )
}

interface CertBlockProps {
  tone: string
  label: string
  dropIcon: string
  dropHint: string
  fileName: string
  onFile: (name: string) => void
  passwordValue: string
  onPassword: (v: string) => void
  thirdLabel: string
  thirdPlaceholder: string
  thirdValue: string
  onThird: (v: string) => void
}

// Reusable certificate card: file upload + password + a third field (alias / cert path).
function CertBlock(props: CertBlockProps) {
  return (
    <div
      style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border-2)',
        borderRadius: 8,
        padding: 14,
      }}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 'bold',
          color: props.tone,
          textTransform: 'uppercase',
          letterSpacing: '.5px',
          marginBottom: 10,
        }}
      >
        {props.label}
      </div>
      <div className="fld" style={{ marginBottom: 8 }}>
        <label>Upload {props.label} File</label>
        <label
          style={{
            display: 'block',
            border: '1px dashed var(--border-2)',
            borderRadius: 6,
            padding: 10,
            textAlign: 'center',
            color: 'var(--text-dim)',
            fontSize: 10,
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: 16, marginBottom: 4 }}>{props.dropIcon}</div>
          <div>{props.dropHint}</div>
          <div style={{ marginTop: 4, color: props.tone }}>
            {props.fileName || 'No file selected'}
          </div>
          <input
            type="file"
            style={{ display: 'none' }}
            onChange={(e) => props.onFile(e.target.files?.[0]?.name ?? '')}
          />
        </label>
      </div>
      <div className="fld" style={{ marginBottom: 8 }}>
        <label>{props.label} Password</label>
        <input
          type="password"
          placeholder="••••••••"
          value={props.passwordValue}
          onChange={(e) => props.onPassword(e.target.value)}
        />
      </div>
      <div className="fld" style={{ margin: 0 }}>
        <label>{props.thirdLabel}</label>
        <input
          placeholder={props.thirdPlaceholder}
          value={props.thirdValue}
          onChange={(e) => props.onThird(e.target.value)}
        />
      </div>
    </div>
  )
}
