import type { Skill } from './skill'
import type { Composition, ComposeStep } from './types'
import { assertPureMapper } from './mapper-purity'

// Mappers MUST be pure functions of their `scope` argument (no outer-closure references):
// emit captures `mapper.toString()` and inlines it into the frozen JS, so a closed-over
// variable would be undefined at runtime. Projection mappers `(s) => ({...})` satisfy this.
class CompositionBuilder<Ctx, Steps extends Record<string, unknown>, Last> {
  constructor(private readonly steps: ComposeStep[], private readonly description?: string) {}

  // Author a one-line "Use when…" trigger for the packaged SKILL.md. Chainable, position-independent;
  // threads through subsequent steps. Without it the packager derives a description from the artifact.
  describe(description: string): CompositionBuilder<Ctx, Steps, Last> {
    return new CompositionBuilder(this.steps, description)
  }

  // One skill: mapper builds its input from the scope; its output binds to `alias`.
  step<Alias extends string, I, O>(
    alias: Alias,
    skill: Skill<I, O>,
    inputs: (scope: { ctx: Ctx } & Steps) => I,
  ): CompositionBuilder<Ctx, Steps & { [P in Alias]: O }, O> {
    const mapperSrc = inputs.toString()
    assertPureMapper(mapperSrc, alias)
    return new CompositionBuilder([...this.steps, { kind: 'skill', alias, skillId: skill.id, mapperSrc }], this.description)
  }

  // Fan out: `select` projects the scope to an array; the mapper skill runs once per element in an
  // isolated agent; the result array (R[]) binds to `alias`. This is the context saver — raw
  // elements are reduced to distillates without ever entering the orchestrator's own context.
  fanout<Alias extends string, E, R>(
    alias: Alias,
    mapper: Skill<E, R>,
    select: (scope: { ctx: Ctx } & Steps) => E[],
  ): CompositionBuilder<Ctx, Steps & { [P in Alias]: R[] }, R[]> {
    const mapperSrc = select.toString()
    assertPureMapper(mapperSrc, alias)
    return new CompositionBuilder([...this.steps, { kind: 'fanout', alias, skillId: mapper.id, mapperSrc }], this.description)
  }

  // Fan in: `select` projects the scope to an array; the reducer skill runs once over the whole
  // array; its output (O) binds to `alias`.
  fanin<Alias extends string, E, O>(
    alias: Alias,
    reducer: Skill<E[], O>,
    select: (scope: { ctx: Ctx } & Steps) => E[],
  ): CompositionBuilder<Ctx, Steps & { [P in Alias]: O }, O> {
    const mapperSrc = select.toString()
    assertPureMapper(mapperSrc, alias)
    return new CompositionBuilder([...this.steps, { kind: 'fanin', alias, skillId: reducer.id, mapperSrc }], this.description)
  }

  build(): Composition<Ctx, Last> {
    return { kind: 'composition', node: { op: 'compose', steps: this.steps }, description: this.description }
  }
}

export function compose<Ctx>(): CompositionBuilder<Ctx, {}, never> {
  return new CompositionBuilder<Ctx, {}, never>([])
}
