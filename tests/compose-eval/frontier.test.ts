import { test, expect } from 'vitest'
import { paretoSet, qualityAtBudget, qualityPerCost, buildCompositionProfile } from '../../src/compose-eval/frontier'

const m = (method: string, quality_mean: number, cost_tokens: number) =>
  ({ method, tags: {}, quality_mean, quality_stdev: 0, cost_agents: 0, cost_tokens, runs: 6 })

test('paretoSet keeps non-dominated methods; drops a dominated one', () => {
  // mid is dominated by hi (>= quality AND <= cost). lo and hi are both on the frontier.
  const methods = [m('lo', 0.6, 50), m('mid', 0.7, 300), m('hi', 0.8, 200)]
  const p = paretoSet(methods).sort()
  expect(p).toEqual(['hi', 'lo'])
})

test('qualityAtBudget: best quality among methods under budget', () => {
  const methods = [m('lo', 0.6, 50), m('hi', 0.8, 200)]
  expect(qualityAtBudget(methods, 100)).toBe('lo')   // hi over budget
  expect(qualityAtBudget(methods, 300)).toBe('hi')   // both fit -> higher quality
  expect(qualityAtBudget(methods, 10)).toBeNull()    // none fit
})

test('qualityPerCost: best quality-per-token', () => {
  const methods = [m('lo', 0.6, 50), m('hi', 0.8, 200)]   // 0.012 vs 0.004 per token
  expect(qualityPerCost(methods)).toBe('lo')
})

test('buildCompositionProfile: quality_at_budget winner + pareto', () => {
  const methods = [m('lo', 0.6, 50), m('mid', 0.7, 300), m('hi', 0.8, 200)]
  const p = buildCompositionProfile('research', methods, { effectiveness_fn: 'quality_at_budget', budget_tokens: 250 })
  expect(p.winner).toBe('hi')               // under 250: lo(0.6) and hi(0.8) -> hi
  expect(p.pareto.sort()).toEqual(['hi', 'lo'])
  expect(p.budget_tokens).toBe(250)
})

test('buildCompositionProfile: quality_per_cost winner, budget_tokens null', () => {
  const methods = [m('lo', 0.6, 50), m('hi', 0.8, 200)]
  const p = buildCompositionProfile('research', methods, { effectiveness_fn: 'quality_per_cost' })
  expect(p.winner).toBe('lo')
  expect(p.budget_tokens).toBeNull()
})
