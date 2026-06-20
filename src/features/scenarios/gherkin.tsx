// Builds and renders syntax-highlighted Gherkin (.feature) test text for scenarios.
import type { Scenario } from '@/types'

/** A styled Gherkin token. cls maps to the .gk/.gv/.gp/.gc colours. */
export interface GSeg {
  text: string
  cls?: 'gk' | 'gv' | 'gp' | 'gc'
}
export type GLine = GSeg[]

const K = (w: string): GSeg => ({ text: w, cls: 'gk' })
const V = (w: string): GSeg => ({ text: w, cls: 'gv' })
const P = (w: string): GSeg => ({ text: `<${w}>`, cls: 'gp' })
const C = (w: string): GSeg => ({ text: w, cls: 'gc' })
const T = (w: string): GSeg => ({ text: w })

// Extracts {placeholder} names from a URL path, e.g. "/users/{id}" -> ["id"].
function pathParamsOf(path: string): string[] {
  return (path.match(/\{([^}]+)\}/g) || []).map((p) => p.replace(/[{}]/g, ''))
}

/** Build the Gherkin for an existing scenario (mirrors scBuildGherkin). */
export function buildScenarioGherkin(sc: Scenario): GLine[] {
  const [method = 'GET', pathRaw] = sc.ep.split(' ')
  const path = pathRaw || sc.ep
  const status = sc.statusCode || (sc.type === 'positive' ? 200 : 400)
  const fields = sc.fields || []
  const validate = sc.validate || []

  const pathParams = pathParamsOf(path)
  // Body/query fields are everything not already carried in the URL path.
  const bodyFields = fields.filter((f) => !pathParams.includes(f))
  const isGet = method === 'GET' || method === 'DELETE'
  const featureLabel = sc.app === 'payment' ? 'PaymentAPI' : 'ProductCatalogAPI'

  const lines: GLine[] = []
  lines.push([K('Feature:'), T(' ' + featureLabel)])
  lines.push([])
  lines.push([T('  '), K('Scenario Outline:'), T(' ' + sc.name)])
  lines.push([T('    '), K('Given'), T(' the API is authenticated with a valid bearer token')])

  pathParams.forEach((p) =>
    lines.push([T('    '), K('And'), T(' the path parameter '), V(`"${p}"`), T(' is set to '), P(p)]),
  )
  const paramLabel = isGet ? 'query parameter' : 'request parameter'
  bodyFields.forEach((f) =>
    lines.push([T('    '), K('And'), T(` the ${paramLabel} `), V(`"${f}"`), T(' is set to '), P(f)]),
  )

  lines.push([T('    '), K('When'), T(' a '), V(method), T(' request is sent to '), V(path)])
  lines.push([T('    '), K('Then'), T(' the response status code should be '), V(String(status))])
  validate.forEach((f) =>
    lines.push([T('    '), K('And'), T(' the response body should contain '), V(`"${f}"`)]),
  )

  // Emit an Examples table (column headers) when there are data-driven fields.
  const allCols = fields.concat(validate.filter((v) => !fields.includes(v)))
  if (allCols.length) {
    lines.push([])
    lines.push([T('    '), K('Examples:')])
    lines.push([T('      | '), T(allCols.join(' | ')), T(' |')])
    lines.push([T('      '), C('# inject rows from linked Test Dataset at run time')])
  }
  return lines
}

export interface ManualGherkinInput {
  service: string
  ep: string
  name: string
  type: string
  status: string
  includedFields: string[]
  validations: { src: 'Response JSON' | 'Database'; field: string; table?: string; column?: string }[]
  dataset: string
}

/** Build Gherkin from the manual builder state (mirrors mtGenerateGherkin). */
export function buildManualGherkin(inp: ManualGherkinInput): GLine[] {
  const [method = 'GET', pathRaw = ''] = inp.ep.split(' ')
  const path = pathRaw
  const pathParams = pathParamsOf(path)
  const included = inp.includedFields.filter((f) => !pathParams.includes(f))
  const isGet = method === 'GET' || method === 'DELETE'
  const hasDs = !!inp.dataset && !inp.dataset.includes('--')

  // Parse the numeric HTTP status; fall back to a sensible default by type/method.
  let status = inp.status ? inp.status.split(' ')[0] : ''
  if (!/^\d+$/.test(status)) status = inp.type === 'positive' ? (method === 'POST' ? '201' : '200') : '400'

  const lines: GLine[] = []
  lines.push([K('Feature:'), T(' ' + (inp.service || 'Service'))])
  lines.push([])
  lines.push([T('  '), K('Scenario Outline:'), T(' ' + (inp.name || inp.ep + ' test'))])
  lines.push([T('    '), K('Given'), T(' the API is authenticated with a valid bearer token')])

  pathParams.forEach((p) =>
    lines.push([T('    '), K('And'), T(' the path parameter '), V(`"${p}"`), T(' is set to '), P(p)]),
  )
  if (included.length) {
    const paramLabel = isGet ? 'query parameter' : 'request parameter'
    included.forEach((f) =>
      lines.push([T('    '), K('And'), T(` the ${paramLabel} `), V(`"${f}"`), T(' is set to '), P(f)]),
    )
  }

  lines.push([T('    '), K('When'), T(' a '), V(method), T(' request is sent to '), V(path)])
  lines.push([T('    '), K('Then'), T(' the response status code should be '), V(status)])

  // Each validation row becomes a Then/And assertion (DB column or JSON field).
  const valCols: string[] = []
  inp.validations.forEach((v) => {
    if (v.src === 'Database') {
      const tbl = v.table?.trim() || 'table'
      const col = v.column?.trim() || 'column'
      valCols.push(col)
      lines.push([
        T('    '), K('And'), T(' database table '), V(`"${tbl}"`), T(' column '), V(`"${col}"`),
        T(' should equal '), P(col),
      ])
    } else {
      const fld = v.field?.trim() || 'field'
      valCols.push(fld)
      lines.push([
        T('    '), K('And'), T(' the response body should contain '), V(`"${fld}"`), T(' equal to '), P(fld),
      ])
    }
  })

  const allCols = pathParams
    .concat(included)
    .concat(valCols.filter((v) => !included.includes(v) && !pathParams.includes(v)))
  if (allCols.length) {
    lines.push([])
    lines.push(
      hasDs
        ? [T('    '), K('Examples:'), T(' '), C(`# bound to dataset "${inp.dataset}"`)]
        : [T('    '), K('Examples:')],
    )
    lines.push([T('      | '), T(allCols.join(' | ')), T(' |')])
    lines.push([
      T('      '),
      C('# ' + (hasDs ? `rows injected from "${inp.dataset}" at run time` : 'link a Test Dataset to populate rows')),
    ])
  }
  return lines
}

// Renders pre-built Gherkin lines, colouring each segment by its token class.
export function GherkinView({ lines, style }: { lines: GLine[]; style?: React.CSSProperties }) {
  return (
    <div className="gherkin-box" style={style}>
      {lines.map((segs, i) => (
        <div key={i}>
          {segs.length === 0
            ? ' '
            : segs.map((s, j) =>
                s.cls ? (
                  <span key={j} className={s.cls}>
                    {s.text}
                  </span>
                ) : (
                  <span key={j}>{s.text}</span>
                ),
              )}
        </div>
      ))}
    </div>
  )
}
