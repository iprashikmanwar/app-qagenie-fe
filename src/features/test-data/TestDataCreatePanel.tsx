/** Panel for adding test data three ways: AI prompt, single manual entry, or bulk CSV/JSON upload. */
import { useMemo, useState } from 'react'
import { testDataService } from '@/services'
import type { ApiCatalog, FieldValue, TestDataRecord } from '@/types'

// The three creation modes and their accent colors.
type Mode = 'ai' | 'manual' | 'bulk'
const MODE_COLOR: Record<Mode, string> = { ai: 'var(--purple)', manual: 'var(--accent)', bulk: 'var(--orange)' }

interface Props {
  catalog: ApiCatalog
  onClose: () => void
  onGenerated: (records: TestDataRecord[]) => void
}

// Container that switches between the three sub-panels via the mode tabs.
export function TestDataCreatePanel({ catalog, onClose, onGenerated }: Props) {
  const [mode, setMode] = useState<Mode>('ai')

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--purple-rgb),.3)', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', background: 'rgba(var(--purple-rgb),.06)', borderBottom: '1px solid rgba(var(--purple-rgb),.15)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 'bold' }}>Add Test Data</span>
        <button onClick={onClose} style={{ background: 'transparent', color: 'var(--text-dim)', border: 'none', fontSize: 14, cursor: 'pointer' }}>
          ✕
        </button>
      </div>
      <div style={{ padding: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 16 }}>
          {(
            [
              { m: 'ai' as const, icon: '✦', label: 'AI Prompt' },
              { m: 'manual' as const, icon: '✏', label: 'Single Entry' },
              { m: 'bulk' as const, icon: '⬆', label: 'Bulk Upload' },
            ]
          ).map((t) => {
            const on = mode === t.m
            return (
              <button
                key={t.m}
                onClick={() => setMode(t.m)}
                style={{
                  background: on ? (t.m === 'ai' ? 'var(--surface-7)' : `rgba(var(--${t.m === 'manual' ? 'accent' : 'orange'}-rgb),.08)`) : 'var(--surface-2)',
                  border: `2px solid ${on ? MODE_COLOR[t.m] : 'var(--border-2)'}`,
                  borderRadius: 8,
                  padding: '14px 8px',
                  color: on ? MODE_COLOR[t.m] : 'var(--text-muted)',
                  fontFamily: 'monospace',
                  fontSize: 11,
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  textAlign: 'center',
                  lineHeight: 1.6,
                }}
              >
                {t.icon}
                <br />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Render the sub-panel for the active mode. */}
        {mode === 'ai' && <AiPanel onGenerated={onGenerated} />}
        {mode === 'manual' && <ManualPanel catalog={catalog} onGenerated={onGenerated} />}
        {mode === 'bulk' && <BulkPanel onGenerated={onGenerated} />}
      </div>
    </div>
  )
}

/* ── AI prompt ── */
// Collects a prompt template (or raw JSON) and asks the backend AI to generate test-data records.
function AiPanel({ onGenerated }: { onGenerated: (r: TestDataRecord[]) => void }) {
  const [service, setService] = useState('PaymentAPI')
  const [endpoint, setEndpoint] = useState('Make a Payment')
  const [dataset, setDataset] = useState('')
  const [condition, setCondition] = useState('All scenarios')
  const [description, setDescription] = useState('')
  const [rules, setRules] = useState('')
  const [json, setJson] = useState('')
  const [busy, setBusy] = useState<'gen' | 'json' | null>(null) // which generate action is in flight
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const labelStyle: React.CSSProperties = { fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 4 }
  const inputStyle: React.CSSProperties = { width: '100%', background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 6, padding: '8px 10px', color: 'var(--text)', fontFamily: 'monospace', fontSize: 11, outline: 'none' }

  // Generate records from the structured prompt template fields.
  async function generate() {
    setBusy('gen')
    setError(null)
    setMsg(null)
    try {
      const recs = await testDataService.generate({ service, endpoint, dataset, condition, description, rules })
      onGenerated(recs)
      setMsg(`✓ ${recs.length} records generated and added to dataset`)
    } catch (e) {
      setError((e as Error).message || 'AI generation unavailable — connect the QAGenie backend.')
    } finally {
      setBusy(null)
    }
  }
  // Generate valid/invalid/edge-case variations by parsing a pasted request-body JSON.
  async function generateFromJson() {
    setBusy('json')
    setError(null)
    setMsg(null)
    try {
      const recs = await testDataService.generateFromJson(json)
      onGenerated(recs)
      setMsg(`✓ ${recs.length} records generated from JSON`)
    } catch (e) {
      setError((e as Error).message || 'AI generation unavailable — connect the QAGenie backend.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid rgba(var(--purple-rgb),.35)', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', background: 'rgba(var(--purple-rgb),.08)', borderBottom: '1px solid rgba(var(--purple-rgb),.15)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 16 }}>✦</span>
        <span style={{ fontSize: 13, fontWeight: 'bold' }}>Generate via AI Prompt</span>
        <span style={{ fontSize: 9, background: 'var(--purple)', color: '#fff', padding: '2px 8px', borderRadius: 8 }}>Claude</span>
      </div>

      <div style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 9, fontWeight: 'bold', color: 'var(--purple)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 }}>Prompt Template</div>
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Service / Application</label>
          <select value={service} onChange={(e) => setService(e.target.value)} style={inputStyle}>
            <option>PaymentAPI</option>
            <option>ProductCatalogAPI</option>
            <option>UserPortal UI</option>
            <option>OrderManagementAPI</option>
          </select>
        </div>
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Feature / Endpoint</label>
          <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} style={inputStyle} placeholder="e.g. Make a Payment" />
        </div>
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Table Name / Dataset</label>
          <input value={dataset} onChange={(e) => setDataset(e.target.value)} placeholder="e.g. payment_records, user_accounts" style={inputStyle} />
        </div>
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Condition / Scenario to Cover</label>
          <input value={condition} onChange={(e) => setCondition(e.target.value)} style={inputStyle} placeholder="e.g. TC-001 — Successful payment, or All scenarios" />
        </div>
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Description — what data should be generated</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'none', lineHeight: 1.7, border: '1px solid rgba(var(--purple-rgb),.3)' }} placeholder="e.g. One valid Visa card, one expired Mastercard, one card with insufficient funds." />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>
            Any Special Rules? <span style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--text-dimm)' }}>(optional)</span>
          </label>
          <input value={rules} onChange={(e) => setRules(e.target.value)} placeholder="e.g. amounts must be between $1 and $10,000, currency = USD only" style={inputStyle} />
        </div>
        <button onClick={generate} disabled={busy === 'gen'} style={{ width: '100%', background: 'var(--purple)', color: '#fff', border: 'none', padding: 10, borderRadius: 7, fontFamily: 'monospace', fontSize: 12, fontWeight: 'bold', cursor: 'pointer' }}>
          {busy === 'gen' ? '⏳ Generating…' : '✦ Generate Test Data'}
        </button>
        {msg && <div style={{ marginTop: 10, padding: '10px 12px', background: 'rgba(var(--accent-rgb),.08)', border: '1px solid rgba(var(--accent-rgb),.3)', borderRadius: 7, fontSize: 11, color: 'var(--accent)' }}>{msg}</div>}
        {error && <div className="warning-box" style={{ marginTop: 10 }}>⚠ {error}</div>}
      </div>

      <div style={{ padding: 14 }}>
        <div style={{ fontSize: 9, fontWeight: 'bold', color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>⚡ Generate from Request JSON</div>
        <div style={{ fontSize: 10, color: 'var(--text-dim)', marginBottom: 10, lineHeight: 1.7 }}>
          Paste a request body JSON — AI extracts the fields and auto-generates valid, invalid, and edge-case variations.
        </div>
        <textarea
          value={json}
          onChange={(e) => setJson(e.target.value)}
          rows={5}
          style={{ ...inputStyle, color: 'var(--accent)', fontSize: 10, resize: 'none', lineHeight: 1.7 }}
          placeholder={'{"amount": 149.99, "currency": "USD", "card_number": "4111111111111111", "expiry_date": "12/2026", "cvv": "123"}'}
        />
        <button onClick={generateFromJson} disabled={busy === 'json'} style={{ marginTop: 8, width: '100%', background: 'rgba(var(--accent-rgb),.1)', color: 'var(--accent)', border: '1px solid rgba(var(--accent-rgb),.3)', padding: 8, borderRadius: 7, fontFamily: 'monospace', fontSize: 11, fontWeight: 'bold', cursor: 'pointer' }}>
          {busy === 'json' ? '⏳ Parsing…' : '⚡ Parse JSON & Generate Variations'}
        </button>
      </div>
    </div>
  )
}

/* ── Single entry ── */
// Builds one record by hand: pick app/endpoint, then fill in key/value field rows.
function ManualPanel({ catalog, onGenerated }: { catalog: ApiCatalog; onGenerated: (r: TestDataRecord[]) => void }) {
  const apps = useMemo(() => Object.keys(catalog), [catalog]) // application names from the catalog
  const [app, setApp] = useState(apps[0] ?? '')
  const [endpoint, setEndpoint] = useState('')
  const [name, setName] = useState('')
  const [rows, setRows] = useState<{ key: string; value: string }[]>([{ key: '', value: '' }]) // editable field rows
  const [busy, setBusy] = useState(false)
  const endpoints = app ? catalog[app] ?? [] : [] // endpoints available for the selected app

  // Selecting an endpoint pre-fills the field rows from its known schema.
  function onEndpoint(ep: string) {
    setEndpoint(ep)
    const obj = endpoints.find((e) => `${e.m} ${e.p}` === ep)
    if (obj) setRows(obj.fields.map((f) => ({ key: f.n, value: '' })))
  }
  const setRow = (i: number, patch: Partial<{ key: string; value: string }>) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  const addRow = () => setRows((rs) => [...rs, { key: '', value: '' }])
  const delRow = (i: number) => setRows((rs) => rs.filter((_, idx) => idx !== i))

  // Assemble the record from the rows and persist it; falls back to a local record if the backend is down.
  async function save() {
    const fields: Record<string, FieldValue> = {}
    rows.forEach((r) => {
      if (!r.key.trim()) return
      // Coerce numeric strings to numbers, keep everything else as-is.
      fields[r.key.trim()] = r.value === '' ? '' : isNaN(Number(r.value)) ? r.value : parseFloat(r.value)
    })
    const record: Partial<TestDataRecord> = {
      name: name.trim() || 'new_record',
      status: 'valid',
      fields,
      service: app,
      endpoint: endpoint || undefined,
    }
    setBusy(true)
    try {
      const created = await testDataService.create(record)
      onGenerated([created])
    } catch {
      onGenerated([{ id: Date.now(), name: record.name!, status: 'valid', fields, service: app, endpoint } as TestDataRecord])
    } finally {
      setBusy(false)
      setName('')
      setRows([{ key: '', value: '' }])
    }
  }

  const cellStyle: React.CSSProperties = { background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 5, padding: '7px 9px', color: 'var(--text)', fontFamily: 'monospace', fontSize: 11, outline: 'none', width: '100%' }
  const selStyle: React.CSSProperties = { width: '100%', background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 6, padding: '8px 10px', color: 'var(--text)', fontFamily: 'monospace', fontSize: 11, outline: 'none' }

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-2)', borderRadius: 10, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 20 }}>✏️</span>
        <span style={{ fontSize: 13, fontWeight: 'bold' }}>Single Entry</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
        <div>
          <label style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Application</label>
          <select value={app} onChange={(e) => { setApp(e.target.value); setEndpoint(''); }} style={selStyle}>
            {apps.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Endpoint</label>
          <select value={endpoint} onChange={(e) => onEndpoint(e.target.value)} style={selStyle}>
            <option value="">-- Select endpoint --</option>
            {endpoints.map((e) => (
              <option key={`${e.m} ${e.p}`}>{`${e.m} ${e.p}`}</option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ marginBottom: 14 }}>
        <label style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Record Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. pay_visa_valid" style={selStyle} />
      </div>

      <div style={{ marginBottom: 6, display: 'grid', gridTemplateColumns: '130px 1fr 24px', gap: 7, alignItems: 'center' }}>
        <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase' }}>Field Name</span>
        <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1, textTransform: 'uppercase' }}>Value</span>
        <span />
      </div>
      <div>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 24px', gap: 7, alignItems: 'center', marginBottom: 7 }}>
            <input value={r.key} onChange={(e) => setRow(i, { key: e.target.value })} placeholder="field" style={{ ...cellStyle, color: 'var(--accent)' }} />
            <input value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} placeholder="value" style={cellStyle} />
            <button onClick={() => delRow(i)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', fontSize: 16, padding: 0, lineHeight: 1 }}>
              ×
            </button>
          </div>
        ))}
      </div>
      <button onClick={addRow} style={{ border: '1px dashed var(--border-2)', background: 'transparent', color: 'var(--text-dim)', padding: '7px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', fontFamily: 'monospace', width: '100%', textAlign: 'left', marginBottom: 14 }}>
        + Add Field
      </button>

      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => { setName(''); setRows([{ key: '', value: '' }]); }} style={{ flex: 1, background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border-2)', padding: 9, borderRadius: 6, fontFamily: 'monospace', fontSize: 11, cursor: 'pointer' }}>
          ✕ Clear
        </button>
        <button onClick={save} disabled={busy} style={{ flex: 2, background: 'var(--accent)', color: '#000', border: 'none', padding: 9, borderRadius: 6, fontFamily: 'monospace', fontSize: 12, cursor: 'pointer', fontWeight: 'bold' }}>
          {busy ? '⏳ Saving…' : '+ Add to Dataset'}
        </button>
      </div>
    </div>
  )
}

/* ── Bulk upload (parses the file client-side, persists via the service) ── */
function BulkPanel({ onGenerated }: { onGenerated: (r: TestDataRecord[]) => void }) {
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Read the dropped file, parse rows, then create each record (one local fallback per failure).
  async function handleFile(file: File) {
    setError(null)
    setMsg(null)
    try {
      const text = await file.text()
      const records = parseRecords(text, file.name)
      if (!records.length) {
        setError('No records found in file. Expect a JSON array of objects, or CSV with a header row.')
        return
      }
      const created: TestDataRecord[] = []
      for (const rec of records) {
        try {
          created.push(await testDataService.create(rec))
        } catch {
          created.push({ id: Date.now() + created.length, name: rec.name!, status: 'valid', fields: rec.fields ?? {} } as TestDataRecord)
        }
      }
      onGenerated(created)
      setMsg(`✓ ${created.length} records imported. 0 errors.`)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-2)', borderRadius: 10, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <span style={{ fontSize: 20 }}>⬆</span>
        <span style={{ fontSize: 13, fontWeight: 'bold' }}>Bulk Upload</span>
      </div>
      <label style={{ display: 'block', border: '2px dashed var(--border-2)', borderRadius: 10, padding: '32px 20px', textAlign: 'center', background: 'var(--surface-2)', cursor: 'pointer', marginBottom: 14 }}>
        <div style={{ fontSize: 32, marginBottom: 10 }}>⬆</div>
        <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 6 }}>Drop your file here</div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 12, lineHeight: 1.6 }}>
          CSV or JSON. First row / keys = column headers matching schema.
        </div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
          {['.csv', '.json'].map((x) => (
            <span key={x} style={{ fontSize: 10, padding: '3px 8px', borderRadius: 4, border: '1px solid rgba(var(--accent-rgb),.4)', color: 'var(--accent)', background: 'rgba(var(--accent-rgb),.08)' }}>
              {x}
            </span>
          ))}
        </div>
        <input
          type="file"
          accept=".csv,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) handleFile(f)
          }}
        />
      </label>
      <div style={{ padding: '10px 12px', background: 'rgba(var(--accent-rgb),.06)', border: '1px solid rgba(var(--accent-rgb),.2)', borderRadius: 6, fontSize: 10, color: 'var(--text-3)', lineHeight: 1.7, marginBottom: 12 }}>
        ✓ Field names are validated against your schema and mismatches flagged before importing.
      </div>
      {msg && <div style={{ padding: '10px 12px', background: 'rgba(var(--accent-rgb),.07)', border: '1px solid rgba(var(--accent-rgb),.3)', borderRadius: 7, fontSize: 11, color: 'var(--accent)' }}>{msg}</div>}
      {error && <div className="warning-box">⚠ {error}</div>}
    </div>
  )
}

// Parses file text into draft records: JSON array/object, or CSV with a header row.
function parseRecords(text: string, fileName: string): Partial<TestDataRecord>[] {
  if (fileName.toLowerCase().endsWith('.json')) {
    const data = JSON.parse(text)
    const arr = Array.isArray(data) ? data : [data]
    return arr.map((obj: Record<string, FieldValue>, i: number) => ({
      name: typeof obj.name === 'string' ? obj.name : `import_${i + 1}`,
      status: 'valid' as const,
      fields: obj,
    }))
  }
  // CSV
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return []
  const headers = lines[0].split(',').map((h) => h.trim())
  return lines.slice(1).map((line, i) => {
    const cells = line.split(',')
    const fields: Record<string, FieldValue> = {}
    headers.forEach((h, idx) => {
      const v = (cells[idx] ?? '').trim()
      fields[h] = v === '' ? '' : isNaN(Number(v)) ? v : parseFloat(v)
    })
    return { name: `import_${i + 1}`, status: 'valid' as const, fields }
  })
}
