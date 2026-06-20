/** Test Data screen: lists test-data records in a table, lets the user view/edit/delete them, and create new ones. */
import { useCallback, useEffect, useState } from 'react'
import { catalogService, testDataService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary } from '@/components/ui'
import type { ApiCatalog, FieldValue, TestDataRecord } from '@/types'
import { TestDataCreatePanel } from './TestDataCreatePanel'

// Maps a record's status to its theme color / display label.
const statusColor = (s: TestDataRecord['status']) =>
  s === 'valid' ? 'var(--accent)' : s === 'expired' ? 'var(--red)' : 'var(--orange)'
const statusLabel = (s: TestDataRecord['status']) =>
  s === 'valid' ? '✓ Valid' : s === 'expired' ? '✗ Invalid' : '⚠ Warning'

// Fall back to defaults when a record has no service/endpoint set.
const svcOf = (r: TestDataRecord) => r.service ?? 'PaymentAPI'
const epOf = (r: TestDataRecord) => r.endpoint ?? 'Make a Payment'

export function TestDataScreen() {
  // Fetch records + API catalog together; AbortSignal cancels if the screen unmounts mid-load.
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([testDataService.list({ signal }), catalogService.get({ signal })]),
    [],
  )
  const state = useAsync(load)
  return (
    <div className="screen active" id="screen-testdata">
      <AsyncBoundary state={state} fallback={[[], {}] as [TestDataRecord[], ApiCatalog]}>
        {([records, catalog]) => <TestDataBody initialRecords={records} catalog={catalog} />}
      </AsyncBoundary>
    </div>
  )
}

// Renders the table + detail/edit panel once data has loaded; holds all interactive state.
function TestDataBody({
  initialRecords,
  catalog,
}: {
  initialRecords: TestDataRecord[]
  catalog: ApiCatalog
}) {
  const [records, setRecords] = useState<TestDataRecord[]>(initialRecords)
  const [activeId, setActiveId] = useState<number | null>(null) // currently opened record's id
  const [editMode, setEditMode] = useState(false)
  const [editFields, setEditFields] = useState<Record<string, string>>({}) // draft field values while editing
  const [sel, setSel] = useState<Record<number, boolean>>({}) // checkbox selection for bulk actions
  const [showCreate, setShowCreate] = useState(false)

  // Re-sync local list when fresh data arrives from the parent (e.g. after a reload).
  useEffect(() => setRecords(initialRecords), [initialRecords])

  // Derived: the open record object and the list of selected ids.
  const active = records.find((r) => r.id === activeId) ?? null
  const selIds = Object.keys(sel).map(Number).filter((id) => sel[id])

  function selectRecord(id: number) {
    setActiveId(id)
    setEditMode(false)
  }
  // Enter edit mode: seed the draft fields from the active record (nulls become empty strings).
  function startEdit() {
    if (!active) return
    setEditMode(true)
    setEditFields(
      Object.fromEntries(Object.entries(active.fields).map(([k, v]) => [k, v === null ? '' : String(v)])),
    )
  }
  // Save edits: coerce string drafts back to typed values, update UI optimistically, then persist.
  async function saveEdit() {
    if (!active) return
    const fields: Record<string, FieldValue> = {}
    for (const [k, v] of Object.entries(editFields)) {
      // Empty -> null; numeric strings -> number; otherwise keep as string.
      fields[k] = v === '' ? null : isNaN(Number(v)) ? v : parseFloat(v)
    }
    const updated = { ...active, fields }
    setRecords((list) => list.map((r) => (r.id === active.id ? updated : r)))
    setEditMode(false)
    try {
      await testDataService.update(active.id, updated)
    } catch (e) {
      console.warn('update failed (backend offline?)', e)
    }
  }
  // Optimistically remove one record, then tell the backend (best-effort).
  async function delRecord(id: number) {
    setRecords((list) => list.filter((r) => r.id !== id))
    if (activeId === id) setActiveId(null)
    try {
      await testDataService.remove(id)
    } catch (e) {
      console.warn('remove failed (backend offline?)', e)
    }
  }
  // Delete all checkbox-selected records in one go.
  async function bulkDelete() {
    const ids = selIds
    setRecords((list) => list.filter((r) => !ids.includes(r.id)))
    setSel({})
    if (active && ids.includes(active.id)) setActiveId(null)
    try {
      await testDataService.bulkRemove(ids)
    } catch (e) {
      console.warn('bulkRemove failed (backend offline?)', e)
    }
  }
  // Toggle a single row's selection checkbox.
  function toggleSel(id: number) {
    setSel((s) => {
      const next = { ...s }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  }
  // Header checkbox: select or clear every row at once.
  function selectAll(checked: boolean) {
    setSel(checked ? Object.fromEntries(records.map((r) => [r.id, true])) : {})
  }
  // Callback from the create panel: append newly created/generated records to the list.
  function onGenerated(newRecords: TestDataRecord[]) {
    setRecords((list) => [...list, ...newRecords])
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 'bold' }}>Test Data</div>
          <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 2 }}>
            Input parameters and records linked to test scenarios. Click a row to view details.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', letterSpacing: 1 }}>{records.length} RECORDS</div>
          <button className="btn btn-green" onClick={() => setShowCreate((s) => !s)}>
            + Add Test Data
          </button>
        </div>
      </div>

      {/* Bulk-action bar: only shown when at least one row is selected. */}
      {selIds.length > 0 && (
        <div
          style={{
            background: 'rgba(var(--purple-rgb),.1)',
            border: '1px solid var(--purple)',
            borderRadius: 7,
            padding: '8px 12px',
            marginBottom: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 11,
          }}
        >
          <span style={{ color: 'var(--purple)', fontWeight: 'bold' }}>{selIds.length} selected</span>
          <button
            onClick={bulkDelete}
            style={{ background: 'rgba(var(--red-rgb),.12)', color: 'var(--red)', border: '1px solid rgba(var(--red-rgb),.25)', padding: '4px 10px', borderRadius: 5, fontFamily: 'monospace', fontSize: 10, cursor: 'pointer' }}
          >
            🗑 Delete Selected
          </button>
          <button
            onClick={() => setSel({})}
            style={{ background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border-2)', padding: '4px 10px', borderRadius: 5, fontFamily: 'monospace', fontSize: 10, cursor: 'pointer' }}
          >
            ✕ Clear
          </button>
        </div>
      )}

      <div className="card" style={{ marginBottom: 14 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ background: 'var(--surface-2)' }}>
              <th style={{ padding: '9px 10px', width: 32 }}>
                <input
                  type="checkbox"
                  checked={records.length > 0 && selIds.length === records.length}
                  onChange={(e) => selectAll(e.target.checked)}
                  style={{ cursor: 'pointer' }}
                />
              </th>
              {['Record Name', 'Service', 'Feature / Endpoint', 'Key Input Params', 'Fields', 'Status', ''].map((h, i) => (
                <th
                  key={h || i}
                  style={{
                    padding: '9px 12px',
                    textAlign: i >= 4 ? 'center' : 'left',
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
            {/* One row per record; clicking opens the detail panel below. */}
            {records.map((r) => {
              const keys = Object.keys(r.fields)
              const isActive = r.id === activeId
              return (
                <tr
                  key={r.id}
                  onClick={() => selectRecord(r.id)}
                  style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer', background: isActive ? 'rgba(var(--accent-rgb),.06)' : undefined }}
                >
                  <td style={{ padding: '9px 10px' }}>
                    <input
                      type="checkbox"
                      checked={!!sel[r.id]}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleSel(r.id)}
                      style={{ cursor: 'pointer' }}
                    />
                  </td>
                  <td style={{ padding: '9px 14px' }}>
                    <span style={{ fontWeight: 'bold', fontSize: 11 }}>{r.name}</span>
                  </td>
                  <td style={{ padding: '9px 12px', fontSize: 10, color: 'var(--purple)', fontWeight: 'bold' }}>{svcOf(r)}</td>
                  <td style={{ padding: '9px 12px', fontSize: 10, color: 'var(--text-dim)' }}>{epOf(r)}</td>
                  <td style={{ padding: '9px 12px', fontSize: 10, fontFamily: 'monospace' }}>
                    {keys.slice(0, 2).map((k) => {
                      const v = String(r.fields[k] ?? 'null')
                      return (
                        <span key={k} style={{ marginRight: 8 }}>
                          <span style={{ color: 'var(--text-dim)' }}>{k}:</span>{' '}
                          <span style={{ color: 'var(--accent)' }}>{v.length > 12 ? v.slice(0, 12) + '…' : v}</span>
                        </span>
                      )
                    })}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center', fontSize: 10, color: 'var(--text-dim)' }}>{keys.length}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3, border: `1px solid ${statusColor(r.status)}`, color: statusColor(r.status) }}>
                      {statusLabel(r.status)}
                    </span>
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    <button
                      className="btn btn-sm"
                      style={{ background: 'rgba(var(--red-rgb),.08)', border: '1px solid rgba(var(--red-rgb),.2)', color: 'var(--red)', padding: '3px 7px' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        delRecord(r.id)
                      }}
                    >
                      🗑
                    </button>
                  </td>
                </tr>
              )
            })}
            {records.length === 0 && (
              <tr>
                <td colSpan={8} style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)', fontSize: 11 }}>
                  No records yet. Click "+ Add Test Data" to create one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Detail / edit panel for the opened record. */}
      {active && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 14 }}>
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 'bold', flex: 1 }}>
              {editMode ? `Editing: ${active.name}` : `${active.name} — ${epOf(active)}`}
            </span>
            {!editMode && (
              <button
                onClick={startEdit}
                style={{ background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border-2)', padding: '4px 10px', borderRadius: 5, fontFamily: 'monospace', fontSize: 10, cursor: 'pointer' }}
              >
                ✎ Edit
              </button>
            )}
            <button onClick={() => setActiveId(null)} style={{ background: 'transparent', color: 'var(--text-dim)', border: 'none', fontSize: 14, cursor: 'pointer' }}>
              ✕
            </button>
          </div>

          {editMode ? (
            <div style={{ padding: 14 }}>
              {Object.keys(active.fields).map((k) => (
                <div key={k} style={{ marginBottom: 9 }}>
                  <label style={{ fontSize: 9, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 4, display: 'block' }}>{k}</label>
                  <input
                    value={editFields[k] ?? ''}
                    onChange={(e) => setEditFields((f) => ({ ...f, [k]: e.target.value }))}
                    style={{ width: '100%', background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 6, padding: '7px 10px', color: 'var(--text)', fontFamily: 'monospace', fontSize: 11, outline: 'none' }}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ gridColumn: '1/-1', display: 'flex', gap: 10, alignItems: 'center', marginBottom: 6, paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: 10, color: 'var(--purple)', fontWeight: 'bold' }}>{svcOf(active)}</span>
                <span style={{ fontSize: 9, color: 'var(--text-dim)' }}>→</span>
                <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>{epOf(active)}</span>
                <span style={{ marginLeft: 'auto', fontSize: 9, padding: '2px 7px', borderRadius: 3, border: `1px solid ${statusColor(active.status)}`, color: statusColor(active.status) }}>
                  {statusLabel(active.status)}
                </span>
                {active.headers && <span style={{ fontSize: 9, color: 'var(--text-dim)' }}>Headers: {active.headers.join(', ')}</span>}
              </div>
              {Object.entries(active.fields).map(([k, v]) => {
                const vc = k === 'amount' ? 'var(--orange)' : v === null || v === '' ? 'var(--red)' : 'var(--text)'
                return (
                  <div key={k} style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)', borderRadius: 6, padding: '8px 10px' }}>
                    <div style={{ fontSize: 9, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 4 }}>{k}</div>
                    <div style={{ fontSize: 11, color: vc, fontFamily: 'monospace', wordBreak: 'break-all' }}>
                      {v === null ? <span style={{ color: 'var(--red)' }}>null</span> : String(v)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {editMode && (
            <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', display: 'flex', gap: 7, justifyContent: 'flex-end' }}>
              <button
                onClick={() => delRecord(active.id)}
                style={{ background: 'rgba(var(--red-rgb),.12)', color: 'var(--red)', border: '1px solid rgba(var(--red-rgb),.25)', padding: '5px 12px', borderRadius: 6, fontFamily: 'monospace', fontSize: 11, cursor: 'pointer' }}
              >
                🗑 Delete
              </button>
              <div style={{ flex: 1 }} />
              <button
                onClick={() => setEditMode(false)}
                style={{ background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border-2)', padding: '5px 12px', borderRadius: 6, fontFamily: 'monospace', fontSize: 11, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                style={{ background: 'var(--accent)', color: '#000', border: 'none', padding: '5px 12px', borderRadius: 6, fontFamily: 'monospace', fontSize: 12, fontWeight: 'bold', cursor: 'pointer' }}
              >
                Save Changes
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create panel (AI / manual / bulk) toggled by the "Add Test Data" button. */}
      {showCreate && (
        <TestDataCreatePanel catalog={catalog} onClose={() => setShowCreate(false)} onGenerated={onGenerated} />
      )}
    </>
  )
}
