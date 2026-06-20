import { test, expect } from 'vitest'
import { parseVariantStrategies, parseLedgerRow, strategyEffectSchema, parseStrategyEffect } from '../../src/core/strategy-records'

test('parseVariantStrategies: variantId -> strategyId[]', () => {
  const v = parseVariantStrategies({ 'v1-baseline': [], 'v2-cot': ['chain-of-thought'] })
  expect(v['v2-cot']!).toEqual(['chain-of-thought'])
})

test('parseLedgerRow accepts a full row, rejects a missing field', () => {
  const row = { run_id: 'r', skill: 'classify-text', model: 'haiku', variant: 'v2-cot', mean: 0.8, stdev: 0.3, runs: 30, frozen_at: '2026-06-07' }
  expect(parseLedgerRow(row).model).toBe('haiku')
  expect(() => parseLedgerRow({ ...row, mean: undefined })).toThrow()
})

test('strategyEffectSchema accepts an observational effect', () => {
  const e = strategyEffectSchema.parse({ strategy: 'chain-of-thought', type: 'reasoning', model: 'haiku', effect: -0.067, confidence: 'observational', n: 1, contexts: ['classify-text'] })
  expect(e.effect).toBeCloseTo(-0.067, 3)
})

test('parseStrategyEffect accepts a valid effect, rejects a missing field', () => {
  const e = { strategy: 'chain-of-thought', type: 'reasoning', model: 'haiku', effect: -0.067, confidence: 'observational', n: 1, contexts: ['classify-text'] }
  expect(parseStrategyEffect(e).model).toBe('haiku')
  expect(() => parseStrategyEffect({ ...e, confidence: undefined })).toThrow()
})
