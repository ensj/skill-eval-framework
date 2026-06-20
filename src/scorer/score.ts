import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { runAssertion, type Assertion, type AssertionResult } from './assertions'
import { runCommandAssertion } from './command'

export interface TupleScore {
  score: number | null         // null when only judge assertions remain (pending resolution)
  pending_judges: boolean      // true when ≥1 llm_judge was deferred to the sweep subagent
  deterministic: Array<AssertionResult & { type: string }>
  judge_deferred: Assertion[]
}

export function scoreTuple(dir: string, assertionsPath: string): TupleScore {
  const assertions = load(readFileSync(assertionsPath, 'utf8')) as Assertion[]
  if (!Array.isArray(assertions)) {
    throw new Error('assertions file must be a YAML list of assertions, got ' + typeof assertions)
  }
  if (assertions.length === 0) {
    throw new Error(`malformed eval: ${assertionsPath} has zero assertions`)
  }
  const deterministic: Array<AssertionResult & { type: string }> = []
  const judge_deferred: Assertion[] = []

  for (const a of assertions) {
    if (a.type === 'llm_judge') { judge_deferred.push(a); continue }
    const r = a.type === 'command' ? runCommandAssertion(a, dir) : runAssertion(a, dir)
    deterministic.push({ ...r, type: a.type })
  }

  const pending_judges = judge_deferred.length > 0
  // No deterministic assertions → there is no score yet; the sweep must resolve the judges.
  // This is the fix for the old vacuous-1.0: a judge-only tuple no longer scores a clean pass.
  if (deterministic.length === 0) {
    return { score: null, pending_judges, deterministic, judge_deferred }
  }
  const totalW = deterministic.reduce((s, d) => s + d.weight, 0)
  // All-zero weights would make every tuple score 0 even when everything passes — a malformed
  // eval, not a model failure (same class as the zero-assertions throw above).
  if (totalW === 0) {
    throw new Error(`malformed eval: ${assertionsPath} has all-zero deterministic assertion weights`)
  }
  // Continuous when the assertion produced a graded `score` (e.g. brief_metrics); else binary pass?1:0.
  const scoreW = deterministic.reduce((s, d) => s + (d.score ?? (d.pass ? 1 : 0)) * d.weight, 0)
  const score = scoreW / totalW
  return { score, pending_judges, deterministic, judge_deferred }
}
