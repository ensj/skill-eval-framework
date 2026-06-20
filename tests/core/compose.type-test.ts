import { z } from 'zod'
import { defineSkill } from '../../src/core/skill'
import { compose } from '../../src/core/compose'

const A = defineSkill({ id: 'a', input: z.object({ text: z.string() }), output: z.object({ cat: z.string() }) })
const B = defineSkill({ id: 'b', input: z.object({ cat: z.string(), text: z.string() }), output: z.object({ schema: z.string() }) })

// OK: mappers return exactly each skill's input, reading ctx + prior aliases
const _ok = compose<{ text: string }>()
  .step('a', A, (s) => ({ text: s.ctx.text }))
  .step('b', B, (s) => ({ cat: s.a.cat, text: s.ctx.text }))
  .build()

// @ts-expect-error  mapper for A returns wrong shape (missing `text`)
const _badShape = compose<{ text: string }>().step('a', A, () => ({ nope: 1 }))

// mapper reads a field that doesn't exist on the prior step's output
const _badField = compose<{ text: string }>()
  .step('a', A, (s) => ({ text: s.ctx.text }))
  // @ts-expect-error  mapper reads a field that doesn't exist on the prior step's output
  .step('b', B, (s) => ({ cat: s.a.NONEXISTENT, text: s.ctx.text }))

// mapper references a step alias not yet defined (scope only has prior steps)
const _badAlias = compose<{ text: string }>()
  // @ts-expect-error  mapper references a step alias not yet defined (scope only has prior steps)
  .step('a', A, (s) => ({ text: s.b.cat }))
