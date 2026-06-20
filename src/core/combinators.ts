import type { Skill } from './skill'
import type { Composition, Step } from './types'
import { assertPureMapper } from './mapper-purity'

function comp<I, O>(node: Composition<I, O>['node']): Composition<I, O> {
  return { kind: 'composition', node }
}

// Sequential — blueprint >>. Two-arg form; variadic overloads chain pairwise.
export function seq<I, M, O>(a: Step<I, M>, b: Step<M, O>): Composition<I, O>
export function seq<I, M1, M2, O>(a: Step<I, M1>, b: Step<M1, M2>, c: Step<M2, O>): Composition<I, O>
export function seq<I, M1, M2, M3, O>(
  a: Step<I, M1>,
  b: Step<M1, M2>,
  c: Step<M2, M3>,
  d: Step<M3, O>,
): Composition<I, O>
export function seq(...steps: Array<Skill<any, any> | Composition<any, any>>): Composition<any, any> {
  return comp({ op: 'seq', steps })
}

// Fan-out — || (map). Input is E[]; mapper maps E -> R.
export function fanout<E, R>(mapper: Skill<E, R>, opts?: { concurrency?: number }): Composition<E[], R[]> {
  return comp({ op: 'fanout', mapper, concurrency: opts?.concurrency ?? 8 })
}

// Fan-in — || (reduce). Reducer's input must accept E[].
export function fanin<E, O>(reducer: Skill<E[], O>): Composition<E[], O> {
  return comp({ op: 'fanin', reducer })
}

// Conditional routing — blueprint C. Branches share I and O; selector key ∈ keyof branches;
// selector input is the classifier's typed output (so reading a nonexistent field is a type error);
// and because K is the selector's return-union, the branch map must cover every key (exhaustive).
export function delegate<I, C, K extends string, O>(
  classifier: Skill<I, C>,
  selector: (c: C) => K,
  branches: Record<K, Step<I, O>>,
  dflt?: Step<I, O>,
): Composition<I, O> {
  // selectorSrc is inlined via toString() exactly like compose() mappers — same closure hazard.
  const selectorSrc = selector.toString()
  assertPureMapper(selectorSrc, `delegate(${classifier.id})`)
  return comp({ op: 'delegate', classifier, selectorSrc, branches, dflt })
}
