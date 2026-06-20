import type { Skill } from './skill'

export type Step<I, O> = Skill<I, O> | Composition<I, O>

// A step inside compose(). Every kind binds one skill to an `alias` and carries a pure mapper
// (`mapperSrc`, captured via Function.toString) of the running scope `{ ctx, ...priorAliases }`:
//   - skill:  mapper returns the skill's input object        (scope -> I)
//   - fanout: mapper returns an array of mapper inputs        (scope -> E[]), one isolated agent each
//   - fanin:  mapper returns the array fed to the reducer     (scope -> E[]), one reducer agent
// fanout/fanin give compose array-reshaping while keeping every stage's access to ctx + priors.
export interface ComposeStep {
  kind: 'skill' | 'fanout' | 'fanin'
  alias: string
  skillId: string
  mapperSrc: string
}

export type Node =
  | { op: 'seq'; steps: Array<Skill<any, any> | Composition<any, any>> }
  | { op: 'compose'; steps: ComposeStep[] }
  | { op: 'fanout'; mapper: Skill<any, any>; concurrency: number }
  | { op: 'fanin'; reducer: Skill<any, any> }
  | {
      op: 'delegate'
      classifier: Skill<any, any>
      selectorSrc: string
      branches: Record<string, Step<any, any>>
      dflt?: Step<any, any>
    }

export interface Composition<I, O> {
  kind: 'composition'
  node: Node
  description?: string   // authored "Use when…" trigger (set via builder .describe()); packager falls back to derived
  // phantom carriers so tsc enforces I/O across combinators (no runtime cost)
  readonly __i?: (i: I) => void
  readonly __o?: O
}
