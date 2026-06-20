import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { briefMetrics, DEFAULT_WEIGHTS, type ReferenceSpec, type MetricWeights, type Brief } from './brief-metrics'

export type Assertion =
  | { type: 'regex'; path: string; pattern: string; must_match?: boolean; must_not_match?: boolean; weight?: number }
  | { type: 'jsonpath'; path: string; query: string; equals?: unknown; contains?: unknown; in_set?: unknown[]; absent?: boolean; weight?: number }
  | { type: 'jsonschema'; path: string; schema?: { type?: string; required?: string[] }; weight?: number }
  | { type: 'file_exists'; path: string; weight?: number }
  | { type: 'file_size_range'; path: string; min_bytes: number; max_bytes: number; weight?: number }
  | { type: 'command'; cmd: string; cwd?: string; expect_exit?: number; stdout_pattern?: string; weight?: number }
  | { type: 'llm_judge'; path?: string; inline?: string; rubric: string; pass_threshold?: number; weight?: number }
  | { type: 'brief_metrics'; path: string; reference: ReferenceSpec; weights?: Partial<MetricWeights>; pass_threshold?: number; weight?: number }

// `score` carries a continuous [0,1] quality when an assertion produces one (e.g. brief_metrics).
// Binary assertions leave it undefined; the scorer falls back to pass?1:0. This is what lets a
// deterministic, low-variance metric contribute a graded signal instead of a hard pass/fail.
export interface AssertionResult { pass: boolean; detail: string; weight: number; score?: number }

// Minimal dotted JSONPath: supports `$.a`, `$.a.b`, `$.a.0.b`. No filters/wildcards (YAGNI v1).
// Only own properties are traversed — prototype-chain keys ($.__proto__, $.constructor, ...)
// resolve to undefined rather than leaking inherited values.
function resolvePath(obj: unknown, query: string): unknown {
  const parts = query.replace(/^\$\.?/, '').split('.').filter(Boolean)
  let cur: any = obj
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined
    if (!Object.prototype.hasOwnProperty.call(cur, p)) return undefined
    cur = (cur as any)[p]
  }
  return cur
}

export function runAssertion(a: Assertion, dir: string): AssertionResult {
  const weight = (a as any).weight ?? 1.0
  const fail = (detail: string): AssertionResult => ({ pass: false, detail, weight })
  const ok = (detail: string): AssertionResult => ({ pass: true, detail, weight })

  switch (a.type) {
    case 'file_exists':
      return existsSync(join(dir, a.path)) ? ok('exists') : fail('missing')
    case 'file_size_range': {
      const p = join(dir, a.path)
      if (!existsSync(p)) return fail('missing')
      const n = statSync(p).size
      return n >= a.min_bytes && n <= a.max_bytes ? ok(`${n} bytes`) : fail(`${n} bytes out of range`)
    }
    case 'regex': {
      const p = join(dir, a.path)
      if (!existsSync(p)) return fail('missing file')
      const text = readFileSync(p, 'utf8')
      const re = new RegExp(a.pattern, 'm')
      const present = re.test(text)
      // Absence is required when must_not_match is true OR must_match is explicitly false.
      const requireAbsent = a.must_not_match === true || a.must_match === false
      if (requireAbsent) return present ? fail('forbidden pattern present') : ok('forbidden pattern absent')
      return present ? ok('pattern present') : fail('pattern absent')
    }
    case 'jsonpath': {
      const p = join(dir, a.path)
      if (!existsSync(p)) return fail('missing file')
      let data: unknown
      try { data = JSON.parse(readFileSync(p, 'utf8')) } catch (e) { return fail(`invalid JSON: ${e}`) }
      const val = resolvePath(data, a.query)
      if (a.absent === true) return val === undefined ? ok('absent') : fail(`present: ${JSON.stringify(val)}`)
      if (a.equals !== undefined) {
        // Deep-compare when the expected value is a non-null object/array; otherwise strict equality.
        const eq = a.equals !== null && typeof a.equals === 'object'
          ? JSON.stringify(val) === JSON.stringify(a.equals)
          : val === a.equals
        return eq ? ok(`= ${JSON.stringify(val)}`) : fail(`got ${JSON.stringify(val)}`)
      }
      if (a.in_set !== undefined) return a.in_set.includes(val as any) ? ok('in set') : fail(`${JSON.stringify(val)} not in set`)
      if (a.contains !== undefined) return Array.isArray(val) && val.includes(a.contains) ? ok('contains') : fail('missing element')
      return val !== undefined ? ok('present') : fail('undefined')
    }
    case 'jsonschema': {
      const p = join(dir, a.path)
      if (!existsSync(p)) return fail('missing file')
      let data: any
      try { data = JSON.parse(readFileSync(p, 'utf8')) } catch (e) { return fail(`invalid JSON: ${e}`) }
      if (data == null || typeof data !== 'object' || Array.isArray(data)) return fail('not an object')
      if (data.type !== 'object') return fail(`type is ${JSON.stringify(data.type)}, want 'object'`)
      if (data.properties == null || typeof data.properties !== 'object' || Array.isArray(data.properties)
          || Object.keys(data.properties).length === 0) return fail('properties must be a non-empty object')
      if (!Array.isArray(data.required)) return fail('required must be an array')
      // If the assertion lists required top-level keys, check they are present (own-property).
      if (Array.isArray(a.schema?.required)) {
        const missing = a.schema!.required!.filter((k) => !Object.prototype.hasOwnProperty.call(data, k))
        if (missing.length) return fail(`missing top-level keys: ${missing.join(',')}`)
      }
      return ok('well-formed object schema')
    }
    case 'brief_metrics': {
      const p = join(dir, a.path)
      if (!existsSync(p)) return fail('missing file')
      let data: any
      try { data = JSON.parse(readFileSync(p, 'utf8')) } catch (e) { return fail(`invalid JSON: ${e}`) }
      if (data == null || typeof data !== 'object') return fail('not an object')
      const brief: Brief = {
        report_markdown: typeof data.report_markdown === 'string' ? data.report_markdown : '',
        citations: Array.isArray(data.citations) ? data.citations.filter((x: unknown) => typeof x === 'string') : [],
        gaps: Array.isArray(data.gaps) ? data.gaps.filter((x: unknown) => typeof x === 'string') : [],
      }
      const weights: MetricWeights = { ...DEFAULT_WEIGHTS, ...(a.weights ?? {}) }
      const m = briefMetrics(brief, a.reference, weights)
      const threshold = a.pass_threshold ?? 0.8
      // Score on the citation-gated, abstention-proof `attributed` axis (gated × citation recall),
      // NOT the legacy additive `blend` — a brief that strips citations or games abstention must not
      // pass. `blend` is kept in the detail for diagnostics only.
      const detail = `attributed=${m.attributed.toFixed(3)} (gated=${m.gated.toFixed(3)} rec=${m.recall.toFixed(2)} faith=${m.faithfulness.toFixed(2)} cov=${m.coverage.toFixed(2)} blend=${m.blend.toFixed(3)})`
      return { pass: m.attributed >= threshold, detail, weight, score: m.attributed }
    }
    default:
      // An unrecognized type is an eval-AUTHORING bug (e.g. `type: regx`), not a model failure.
      // Returning fail() here would score the tuple 0 with exit 0 — indistinguishable from a bad
      // model output, silently deflating that variant sweep-wide. Same class as score.ts's
      // zero-assertions throw. (`command` and `llm_judge` never reach here: score.ts routes them.)
      throw new Error(`unknown assertion type '${(a as any).type}'`)
  }
}
