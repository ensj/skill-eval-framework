import { test, expect } from 'vitest'
import { priceFor, costUsd, methodCostUsd } from '../../src/compose-eval/pricing'
import { paretoSet, qualityPerCost } from '../../src/compose-eval/frontier'
import type { MethodResult } from '../../src/core/composition-profile'

test('priceFor resolves dated ids by family prefix; unknown throws', () => {
  expect(priceFor('claude-haiku-4-5-20251001')).toEqual({ input: 1, output: 5 })
  expect(priceFor('claude-opus-4-8')).toEqual({ input: 5, output: 25 })
  expect(() => priceFor('gpt-4')).toThrow(/unknown model/)
})

test('costUsd weights tokens by model — Opus output costs 5x Haiku', () => {
  expect(costUsd('claude-haiku-4-5', 1_000_000, 1_000_000)).toBeCloseTo(6) // 1 + 5
  expect(costUsd('claude-opus-4-8', 1_000_000, 1_000_000)).toBeCloseTo(30) // 5 + 25
})

test('methodCostUsd sums per-step across mixed model tiers', () => {
  const usd = methodCostUsd([
    { model: 'claude-haiku-4-5', inputTokens: 1_000_000, outputTokens: 0 }, // $1
    { model: 'claude-opus-4-8', inputTokens: 0, outputTokens: 1_000_000 },  // $25
  ])
  expect(usd).toBeCloseTo(26)
})

const M = (over: Partial<MethodResult>): MethodResult => ({
  method: 'm', tags: {}, quality_mean: 0.8, quality_stdev: 0, cost_agents: 1, cost_tokens: 100, runs: 3, ...over,
})

test('frontier ranks on cost_usd when all methods report it — flips the token-based verdict', () => {
  // A uses FEWER tokens but on Opus; B uses MORE tokens but on Haiku. Equal quality.
  // Token axis would call A cheaper; dollar axis correctly calls B cheaper.
  const a = M({ method: 'a-opus', cost_tokens: 100, cost_usd: costUsd('claude-opus-4-8', 50, 50) }) // ~$0.0015
  const b = M({ method: 'b-haiku', cost_tokens: 300, cost_usd: costUsd('claude-haiku-4-5', 150, 150) }) // ~$0.0009
  expect(qualityPerCost([a, b])).toBe('b-haiku')          // dollars: B wins
  expect(paretoSet([a, b]).sort()).toEqual(['b-haiku'])   // B dominates A (equal quality, lower $)
})

test('frontier falls back to cost_tokens when cost_usd absent (backward compatible)', () => {
  const a = M({ method: 'a', cost_tokens: 100 })
  const b = M({ method: 'b', cost_tokens: 300 })
  expect(qualityPerCost([a, b])).toBe('a') // fewer tokens wins when no dollar data
})
