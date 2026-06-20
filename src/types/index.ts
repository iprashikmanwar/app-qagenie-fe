/**
 * Domain models for QAGenie.
 *
 * These mirror the shapes produced by the backend (`app-qagenie`, Spring Boot)
 * and consumed across the UI. They are derived from the original product
 * mock-up's data shapes but contain NO seed data — every value at runtime comes
 * from the service layer (see `src/services`).
 */

/* ── Shared scalar unions ───────────────────────────────────────────── */
export type ScenarioType = 'positive' | 'negative'
export type ScenarioSource = 'ai' | 'manual' | 'jira'
export type RiskLevel = 'High' | 'Medium' | 'Low'
export type RecordStatus = 'valid' | 'expired' | 'warn'
export type ExecStatus = 'idle' | 'running' | 'passed' | 'failed'
export type AppType = 'backend' | 'frontend'

/* ── API catalog (source of truth for endpoints + request fields) ───── */
export interface EndpointField {
  /** field name */
  n: string
  /** scalar type: string | number | bool | uuid | array | … */
  type: string
  /** required? */
  req: boolean
}

export interface Endpoint {
  /** HTTP method */
  m: string
  /** path, e.g. /api/payments/charge */
  p: string
  /** human description */
  d: string
  /** accent colour token, e.g. var(--accent) */
  c: string
  fields: EndpointField[]
}

/** Application name → its endpoints. */
export type ApiCatalog = Record<string, Endpoint[]>

/* ── Scenarios ──────────────────────────────────────────────────────── */
export interface Scenario {
  id: number
  /** owning application key, e.g. "payment" */
  app: string
  name: string
  /** endpoint label, e.g. "POST /payments/charge" */
  ep: string
  type: ScenarioType
  src: ScenarioSource
  risk: RiskLevel
  statusCode: number
  /** request field names used by this scenario */
  fields: string[]
  /** response/db fields validated by this scenario */
  validate: string[]
  desc: string
}

/* ── Test data records ──────────────────────────────────────────────── */
export type FieldValue = string | number | boolean | null

export interface TestDataRecord {
  id: number
  name: string
  status: RecordStatus
  fields: Record<string, FieldValue>
  /** routing metadata — which service/endpoint this record feeds */
  service?: string
  endpoint?: string
  headers?: string[]
}

/* ── Execution ──────────────────────────────────────────────────────── */
// A scenario as it appears in the execution queue, with live run status.
export interface ExecutionScenario {
  id: number
  name: string
  ep: string
  type: ScenarioType
  risk: RiskLevel
  /** suites this scenario belongs to, e.g. ["smoke","regression","payment"] */
  suite: string[]
  /** estimated duration label, e.g. "2.3s" */
  est: string
  status: ExecStatus
}

// Run-time options chosen before kicking off an execution.
export interface ExecutionConfig {
  env: string
  workers: number
  timeoutSec: number
  stopOnFailure: boolean
  captureScreenshots: boolean
  retryFlaky: boolean
}

// One colored line of streamed execution console output.
export interface ExecutionLogLine {
  text: string
  color?: string
}

/* ── Applications (onboarding) ──────────────────────────────────────── */
export interface Application {
  id: string
  name: string
  type: AppType
  /** environment label, e.g. "Staging" */
  env: string
  endpointCount: number
  scenarioCount: number
  /** e.g. "PaymentAPI" base path or repo */
  source?: string
  lastSync?: string
  status?: string
  /** spec format label, e.g. "OpenAPI", "DOM", "AsyncAPI" */
  specFormat?: string
  /** version label, e.g. "v2.4" */
  version?: string
  /** subtitle line for list rows (change tracker) */
  subtitle?: string
  /** number of detected spec changes awaiting heal */
  pendingChanges?: number
  /** accent colour token for the status dot */
  dotColor?: string
  /** capability tags, e.g. ["REST","OpenAPI"] */
  tags?: string[]
}

/* ── Dashboard ──────────────────────────────────────────────────────── */
// A single KPI tile on the dashboard.
export interface DashboardStat {
  key: string
  label: string
  value: string
  /** accent class: g | r | p | o */
  tone: 'g' | 'r' | 'p' | 'o'
  delta?: string
  deltaDir?: 'up' | 'dn'
}

// An AI-surfaced alert/recommendation card, color-coded by severity.
export interface Insight {
  id: string
  level: 'red' | 'yellow' | 'green'
  title: string
  desc: string
}

export interface DashboardData {
  stats: DashboardStat[]
  insights: Insight[]
}

/* ── Users & roles ──────────────────────────────────────────────────── */
export type UserStatus = 'active' | 'pending'

// A team member row in the Users screen.
export interface User {
  id: number
  name: string
  email: string
  role: string
  status: UserStatus
  scenarios: number
  lastActive: string
}

/** One row of the role-permissions matrix; each role column carries a
 *  capability token: edit | view | create | run | signoff | '—'. */
export interface PermissionMatrixRow {
  section: string
  desc: string
  admin: string
  lead: string
  qa: string
  re: string
  biz: string
  viewer: string
}

/* ── Coverage ───────────────────────────────────────────────────────── */
// Per-endpoint test-coverage breakdown.
export interface CoverageEndpoint {
  method: string
  path: string
  scenarios: number
  /** positive scenario count */
  pos: number
  /** negative scenario count */
  neg: number
  /** included in at least one test flow? */
  flow: boolean
  /** has linked test data? */
  data: boolean
  /** request field names referenced by this endpoint */
  fields: string[]
}

// Coverage grouped under one application.
export interface CoverageApp {
  app: string
  /** spec label, e.g. "OpenAPI 3.0 · 8 endpoints" */
  spec?: string
  endpoints: CoverageEndpoint[]
}

/* ── Project settings ───────────────────────────────────────────────── */
export interface ProjectSettings {
  name: string
  narId: string
  projectKey: string
  environment: string
  description: string
  specSources: {
    swaggerUrl: string
    confluenceUrl: string
    jiraUrl: string
  }
  keystore: { fileName: string; password: string; alias: string }
  truststore: { fileName: string; password: string; certPath: string }
  database: {
    type: string
    host: string
    port: string
    name: string
    username: string
    password: string
  }
}

// Blank defaults used to seed a new/unsaved project form.
export const EMPTY_PROJECT: ProjectSettings = {
  name: '',
  narId: '',
  projectKey: '',
  environment: 'Staging',
  description: '',
  specSources: { swaggerUrl: '', confluenceUrl: '', jiraUrl: '' },
  keystore: { fileName: '', password: '', alias: '' },
  truststore: { fileName: '', password: '', certPath: '' },
  database: { type: 'PostgreSQL', host: '', port: '', name: '', username: '', password: '' },
}

/* ── Reports ────────────────────────────────────────────────────────── */
export interface ReportSummary {
  stats: { label: string; value: string; tone?: string }[]
  passed: number
  failed: number
  prevRun?: { passed: number; failed: number }
  flakiness: { id: string; name: string; rate: number }[]
  failures: { id: string; name: string; ep: string; error: string }[]
  uncovered: string[]
  partial: { ep: string; covered: number; total: number }[]
  aiAnalysis?: string
}

/* ── AI usage ───────────────────────────────────────────────────────── */
// Headline AI-usage metric (e.g. total tokens, total cost).
export interface AiUsageStat {
  label: string
  value: string
  sub?: string
}

// AI token/cost usage broken down per product feature.
export interface AiUsageRow {
  feature: string
  calls: number
  inputTokens: number
  outputTokens: number
  cost: number
  share: number
}

export interface AiUsageData {
  stats: AiUsageStat[]
  byFeature: AiUsageRow[]
  months: string[]
}

/* ── Test flows ─────────────────────────────────────────────────────── */
// Maps a step input field to its source (constant or a prior step's output).
export interface FlowFieldMapping {
  field: string
  source: string
}

// One scenario invocation within a chained test flow.
export interface FlowStep {
  id: number
  scenarioId: number
  name: string
  ep: string
  method: string
  inputs: FlowFieldMapping[]
  continueOnFailure: boolean
}

// An ordered sequence of steps run as one end-to-end flow.
export interface TestFlow {
  id: number
  name: string
  steps: FlowStep[]
}

/* ── Change tracker / auto-heal ─────────────────────────────────────── */
export type ChangeKind = 'added' | 'removed' | 'renamed'

// A single spec change (added/removed/renamed field) and its test impact.
export interface DetectedChange {
  id: string
  kind: ChangeKind
  field: string
  oldValue?: string
  newValue?: string
  impact: string
  fixed?: boolean
}

// One line of a baseline-vs-latest spec diff view.
export interface DiffLine {
  text: string
  kind?: 'add' | 'del' | 'ren'
}

// Full drift analysis for an app: diff, detected changes, and impact summary.
export interface ChangeAnalysis {
  app: string
  /** false when the spec is up to date (no drift) */
  drift: boolean
  baseline: DiffLine[]
  latest: DiffLine[]
  changes: DetectedChange[]
  summary: {
    added: number
    removed: number
    renamed: number
    testsImpacted: number
    datasetsImpacted: number
  }
}
