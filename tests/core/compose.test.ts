import { test, expect } from 'vitest'
import { z } from 'zod'
import { compose } from '../../src/core/compose'
import { defineSkill } from '../../src/core/skill'

const a = defineSkill({ id: 'a', input: z.object({ x: z.string() }), output: z.object({ y: z.string() }) })

test('.describe() sets an authored description on the built composition', () => {
  const c = compose<{ x: string }>()
    .describe('Use when you need a y from an x.')
    .step('a', a, (s) => ({ x: s.ctx.x }))
    .build()
  expect(c.description).toBe('Use when you need a y from an x.')
  expect(c.node.op).toBe('compose')
})

test('description threads through steps regardless of chain position', () => {
  const c = compose<{ x: string }>()
    .step('a', a, (s) => ({ x: s.ctx.x }))
    .describe('after the step')
    .build()
  expect(c.description).toBe('after the step')
})

test('no .describe() leaves description undefined (packager then derives one)', () => {
  const c = compose<{ x: string }>().step('a', a, (s) => ({ x: s.ctx.x })).build()
  expect(c.description).toBeUndefined()
})

test('compose() rejects a mapper that closes over an outer binding', () => {
  const leaked = { x: 'x' }
  expect(() =>
    compose<{ question: string }>().step('ask', a, () => ({ ...leaked })),
  ).toThrow(/ask[\s\S]*leaked/)
})
