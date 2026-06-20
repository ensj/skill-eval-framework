import { test, expect } from 'vitest'
import { parseQualityScore, parseCompositionProfile } from '../../src/core/composition-profile'

// Judge returns subscores only; harness computes overall as unweighted mean.
const score = {
  subscores: { accuracy: 0.9, coverage: 0.8, citations: 0.8, freshness: 0.78 },
  justification: 'well cited, covers the question',
}
const profile = {
  contract_id: 'research', effectiveness_fn: 'quality_at_budget', budget_tokens: 200000,
  methods: [
    { method: 'wide-fanout', tags: { breadth: 'wide' }, quality_mean: 0.82, quality_stdev: 0.06, cost_agents: 14, cost_tokens: 310000, runs: 6 },
    { method: 'lean-linear', tags: { breadth: 'narrow' }, quality_mean: 0.71, quality_stdev: 0.05, cost_agents: 4, cost_tokens: 70000, runs: 6 },
  ],
  pareto: ['lean-linear', 'wide-fanout'], winner: 'lean-linear',
}

test('parseQualityScore computes overall as mean of subscores (harness aggregates)', () => {
  // (0.9 + 0.8 + 0.8 + 0.78) / 4 = 0.82
  expect(parseQualityScore(score).overall).toBeCloseTo(0.82, 5)
})

test('parseQualityScore rejects an out-of-range subscore', () => {
  expect(() => parseQualityScore({ ...score, subscores: { ...score.subscores, accuracy: 1.4 } })).toThrow()
})

test('parseCompositionProfile accepts a valid profile', () => {
  expect(parseCompositionProfile(profile).winner).toBe('lean-linear')
})

test('parseCompositionProfile accepts winner null', () => {
  expect(parseCompositionProfile({ ...profile, winner: null }).winner).toBeNull()
})
