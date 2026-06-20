// Scenarios screen: searchable/filterable list of QA scenarios with a detail panel and add/edit form.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { catalogService, scenariosService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary } from '@/components/ui'
import type { ApiCatalog, Scenario } from '@/types'
import { buildScenarioGherkin, GherkinView } from './gherkin'
import { ScenarioForm } from './ScenarioForm'

type FilterKey = 'all' | 'positive' | 'negative' | 'ai' | 'jira' | 'manual'
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'positive', label: '✅ Positive' },
  { key: 'negative', label: '❌ Negative' },
  { key: 'ai', label: 'AI' },
  { key: 'jira', label: 'Jira' },
  { key: 'manual', label: 'Manual' },
]

// Top-level screen: fetches scenarios + API catalog, then hands them to the body once loaded.
export function ScenariosScreen() {
  // Load scenarios and the endpoint catalog together; AbortSignal cancels stale requests.
  const load = useCallback(
    (signal: AbortSignal) =>
      Promise.all([scenariosService.list({ signal }), catalogService.get({ signal })]),
    [],
  )
  const state = useAsync(load)
  return (
    <div className="screen active" id="screen-scenarios">
      <AsyncBoundary
        state={state}
        minHeight="calc(100vh - 120px)"
        fallback={[[], {}] as [Scenario[], ApiCatalog]}
      >
        {([scenarios, catalog]) => (
          <ScenariosBody initialScenarios={scenarios} catalog={catalog} />
        )}
      </AsyncBoundary>
    </div>
  )
}

// Main UI: holds the working scenario list and all selection/filter/dialog state.
function ScenariosBody({
  initialScenarios,
  catalog,
}: {
  initialScenarios: Scenario[]
  catalog: ApiCatalog
}) {
  const [items, setItems] = useState<Scenario[]>(initialScenarios)
  const [activeId, setActiveId] = useState<number | null>(initialScenarios[0]?.id ?? null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [sel, setSel] = useState<Record<number, boolean>>({})
  const [tab, setTab] = useState<'details' | 'steps' | 'data' | 'history'>('details')
  const [delTarget, setDelTarget] = useState<number | null>(null)
  const [form, setForm] = useState<{ open: boolean; editId: number | null }>({ open: false, editId: null })

  // Re-sync the working list whenever a fresh load replaces the initial scenarios.
  useEffect(() => setItems(initialScenarios), [initialScenarios])

  // Derived list: matches the search text and the active type/source filter.
  const filtered = useMemo(
    () =>
      items.filter((s) => {
        const mq = s.name.toLowerCase().includes(search.toLowerCase())
        const mt = filter === 'all' || s.type === filter || s.src === filter
        return mq && mt
      }),
    [items, search, filter],
  )

  const active = items.find((s) => s.id === activeId) ?? null
  // IDs currently checked for bulk actions (selection is stored as an id->bool map).
  const selIds = Object.keys(sel).map(Number).filter((id) => sel[id])

  // Toggle a single row's checkbox in the selection map.
  function toggleSel(id: number) {
    setSel((s) => {
      const next = { ...s }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  }
  const clearSel = () => setSel({})

  // Optimistically remove selected scenarios locally, then tell the backend (tolerates offline).
  async function bulkDelete() {
    const ids = selIds
    setItems((list) => list.filter((s) => !ids.includes(s.id)))
    clearSel()
    if (active && ids.includes(active.id)) setActiveId(null)
    try {
      await scenariosService.bulkRemove(ids)
    } catch (e) {
      console.warn('bulkRemove failed (backend offline?)', e)
    }
  }
  // Clone selected scenarios with new temp ids ("Copy of …"), then persist to the backend.
  async function bulkDuplicate() {
    const ids = selIds
    const copies = items
      .filter((s) => ids.includes(s.id))
      .map((o, i) => ({ ...o, id: Date.now() + i, name: 'Copy of ' + o.name }))
    setItems((list) => [...list, ...copies])
    clearSel()
    try {
      await scenariosService.duplicate(ids)
    } catch (e) {
      console.warn('duplicate failed (backend offline?)', e)
    }
  }
  // Delete the single scenario the delete-confirmation dialog is targeting.
  async function confirmDelete() {
    const id = delTarget
    setDelTarget(null)
    if (id == null) return
    setItems((list) => list.filter((s) => s.id !== id))
    if (activeId === id) setActiveId(null)
    try {
      await scenariosService.remove(id)
    } catch (e) {
      console.warn('remove failed (backend offline?)', e)
    }
  }

  // Form callback: append newly created scenarios and select the last one.
  function handleAdd(scs: Scenario[]) {
    if (!scs.length) {
      setForm({ open: false, editId: null })
      return
    }
    setItems((list) => [...list, ...scs])
    setActiveId(scs[scs.length - 1].id)
    setForm({ open: false, editId: null })
  }
  // Form callback: replace the edited scenario in place.
  function handleUpdate(sc: Scenario) {
    setItems((list) => list.map((s) => (s.id === sc.id ? sc : s)))
    setActiveId(sc.id)
    setForm({ open: false, editId: null })
  }

  return (
    <>
      {/* Bulk action bar — only visible when one or more rows are selected */}
      <div className={selIds.length ? 'show' : ''} id="sc-bulk-bar">
        <span id="sc-bulk-count" style={{ color: 'var(--purple)' }}>
          {selIds.length} selected
        </span>
        <button className="btn btn-ghost btn-sm" onClick={bulkDuplicate}>
          ⧉ Duplicate
        </button>
        <button className="btn btn-red btn-sm" onClick={bulkDelete}>
          🗑 Delete
        </button>
        <button className="btn btn-ghost btn-sm" onClick={clearSel}>
          ✕ Clear
        </button>
      </div>

      <div id="sc-wrap">
        {/* LEFT LIST */}
        <div id="sc-list-panel">
          <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div id="sc-search">
              <input
                placeholder="🔍 Search scenarios…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div id="sc-filter-bar">
              {FILTERS.map((f) => (
                <span
                  key={f.key}
                  className={`fc${filter === f.key ? ' on' : ''}`}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </span>
              ))}
            </div>
            <div id="sc-items">
              {filtered.map((sc) => {
                const isSel = !!sel[sc.id]
                return (
                  <div
                    key={sc.id}
                    className={`sc-item${sc.id === activeId ? ' active' : ''}`}
                    onClick={() => setActiveId(sc.id)}
                  >
                    <div
                      className={`sc-cb${isSel ? ' on' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleSel(sc.id)
                      }}
                    >
                      {isSel ? '✓' : ''}
                    </div>
                    <span style={{ fontSize: 12 }}>{sc.type === 'positive' ? '✅' : '❌'}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="sc-name">{sc.name}</div>
                      <div className="sc-ep">{sc.ep}</div>
                    </div>
                    <span className={`sc-src ${sc.src}`}>{sc.src.toUpperCase()}</span>
                    <div className="sc-actions">
                      <button
                        className="ic-btn edit"
                        onClick={(e) => {
                          e.stopPropagation()
                          setActiveId(sc.id)
                          setForm({ open: true, editId: sc.id })
                        }}
                      >
                        ✎
                      </button>
                      <button
                        className="ic-btn del"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDelTarget(sc.id)
                        }}
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                )
              })}
              {filtered.length === 0 && (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-dim)', fontSize: 11 }}>
                  No scenarios match.
                </div>
              )}
            </div>
            <div id="sc-list-footer">
              <button
                className="btn btn-green"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => setForm({ open: true, editId: null })}
              >
                + Add Scenario
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT DETAIL PANEL */}
        <div id="sc-right" style={{ position: 'relative' }}>
          <div className="card" style={{ height: '100%', position: 'relative', overflow: 'hidden' }}>
            <div className="panel-tabs">
              {(['details', 'steps', 'data', 'history'] as const).map((t) => (
                <div
                  key={t}
                  className={`ptab${tab === t ? ' active' : ''}`}
                  onClick={() => setTab(t)}
                >
                  {t === 'details' ? 'Details' : t === 'steps' ? 'Steps' : t === 'data' ? 'Test Data' : 'History'}
                </div>
              ))}
            </div>
            {active ? (
              <ScenarioDetail
                key={active.id}
                sc={active}
                tab={tab}
                onEdit={() => setForm({ open: true, editId: active.id })}
                onDelete={() => setDelTarget(active.id)}
              />
            ) : (
              <div className="empty-state">
                <div className="empty-icon">≡</div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  Select a scenario to view its details.
                </div>
              </div>
            )}
          </div>

          <ScenarioForm
            open={form.open}
            catalog={catalog}
            editScenario={form.editId != null ? items.find((s) => s.id === form.editId) ?? null : null}
            onClose={() => setForm({ open: false, editId: null })}
            onAdd={handleAdd}
            onUpdate={handleUpdate}
          />

          <div className={`del-overlay${delTarget != null ? ' show' : ''}`}>
            <div className="del-box">
              <div className="del-icon">🗑</div>
              <div className="del-title">Delete Scenario?</div>
              <div className="del-desc">
                "{items.find((s) => s.id === delTarget)?.name}" will be permanently removed.
              </div>
              <div className="del-acts">
                <button className="btn btn-ghost" onClick={() => setDelTarget(null)}>
                  Cancel
                </button>
                <button className="btn btn-red" onClick={confirmDelete}>
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

// Small label/value row used in the scenario details tab.
function metaRow(label: string, value: React.ReactNode) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: 11,
        padding: '7px 10px',
        background: 'var(--surface-2)',
        borderRadius: 6,
      }}
    >
      <span style={{ color: 'var(--text-dim)' }}>{label}</span>
      {value}
    </div>
  )
}

// Right-hand detail panel; renders one of four tabs (details / steps / data / history) for a scenario.
function ScenarioDetail({
  sc,
  tab,
  onEdit,
  onDelete,
}: {
  sc: Scenario
  tab: 'details' | 'steps' | 'data' | 'history'
  onEdit: () => void
  onDelete: () => void
}) {
  // Map scenario attributes to CSS tag classes / labels / status colour.
  const typeC = sc.type === 'positive' ? 'tag-g' : 'tag-r'
  const srcC = sc.src === 'ai' ? 'tag-p' : sc.src === 'jira' ? 'tag-o' : ''
  const srcLabel = sc.src === 'ai' ? 'AI Generated' : sc.src === 'jira' ? 'From Jira' : 'Manual'
  const riskC = sc.risk === 'High' ? 'tag-r' : sc.risk === 'Medium' ? 'tag-o' : ''
  const statusCode = sc.statusCode || (sc.type === 'positive' ? 200 : 400)
  const statusColor = statusCode < 300 ? 'var(--accent)' : statusCode < 500 ? 'var(--orange)' : 'var(--red)'
  const appLabel = sc.app === 'payment' ? 'PaymentAPI' : sc.app === 'product' ? 'ProductCatalogAPI' : sc.app

  if (tab === 'details')
    return (
      <div className="panel-body">
        <div className="panel-actions">
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>
            ✎ Edit
          </button>
          <button className="btn btn-red btn-sm" onClick={onDelete}>
            🗑 Delete
          </button>
          <button className="btn btn-green btn-sm">▶ Run</button>
        </div>
        <div className="detail-title">{sc.name}</div>
        <div className="detail-tags">
          <span className={`tag ${typeC}`}>{sc.type}</span>
          <span className={`tag ${srcC}`}>{srcLabel}</span>
          <span className={`tag ${riskC}`}>{sc.risk} Risk</span>
          <span className="tag" style={{ borderColor: statusColor, color: statusColor, background: 'rgba(0,0,0,.06)' }}>
            HTTP {statusCode}
          </span>
        </div>
        <div className="detail-desc">{sc.desc}</div>
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {metaRow('Application', <span style={{ color: 'var(--accent)' }}>{appLabel}</span>)}
          {metaRow('Endpoint', <span>{sc.ep}</span>)}
          {metaRow('Type', <span className={`tag ${typeC}`}>{sc.type}</span>)}
          {metaRow('Risk Level', <span className={`tag ${riskC}`}>{sc.risk}</span>)}
          {metaRow('Source', <span className={`tag ${srcC}`}>{srcLabel}</span>)}
        </div>
        {sc.src === 'ai' && (
          <div className="ai-box" style={{ marginTop: 12 }}>
            <div className="ai-box-title">
              ✦ AI Context <span className="ai-chip">Claude</span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-3)', lineHeight: 1.6, marginBottom: 9 }}>
              Generated from {sc.ep}. Additional edge-case suggestions available.
            </div>
            <button className="btn btn-ghost btn-sm">View suggestions →</button>
          </div>
        )}
      </div>
    )

  if (tab === 'steps')
    return (
      <div className="panel-body">
        <div
          style={{
            fontSize: 9,
            color: 'var(--text-dim)',
            letterSpacing: 1,
            textTransform: 'uppercase',
            fontWeight: 'bold',
            marginBottom: 10,
          }}
        >
          Gherkin Test Steps
        </div>
        {/* Render the scenario's auto-generated Gherkin steps */}
        <GherkinView lines={buildScenarioGherkin(sc)} style={{ marginBottom: 12 }} />
        <div style={{ marginTop: 10 }}>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>
            ✎ Edit Steps
          </button>
        </div>
      </div>
    )

  if (tab === 'data')
    return (
      <div className="panel-body">
        <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
          Validated response fields:{' '}
          {sc.validate.length ? (
            sc.validate.map((v) => (
              <span key={v} className="tag tag-g" style={{ marginRight: 4 }}>
                {v}
              </span>
            ))
          ) : (
            <span style={{ color: 'var(--text-dim)' }}>none</span>
          )}
        </div>
      </div>
    )

  return (
    <div className="panel-body">
      <div className="empty-state" style={{ minHeight: 160 }}>
        <div className="empty-icon">↻</div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
          Run history will appear here once this scenario has been executed.
        </div>
      </div>
    </div>
  )
}
