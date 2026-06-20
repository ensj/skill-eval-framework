import { test, expect } from 'vitest'
import { defineStrategy } from '../../src/core/strategy'
import { STRATEGIES, STRATEGY_BY_ID } from '../../src/strategies/index'

test('defineStrategy carries its fields', () => {
  const s = defineStrategy({ id: 'x', type: 'reasoning', fragment: 'think', slot: 20, description: 'd' })
  expect(s.kind).toBe('strategy')
  expect(s.type).toBe('reasoning')
})

test('registry has the starter strategies plus self-consistency, indexed by id', () => {
  expect(STRATEGIES).toHaveLength(8)
  expect(STRATEGY_BY_ID['chain-of-thought']!.type).toBe('reasoning')
  expect(STRATEGY_BY_ID['hard-gate']!.type).toBe('discipline')
  expect(STRATEGY_BY_ID['few-shot']!.type).toBe('grounding')
  expect(STRATEGY_BY_ID['structured-output']!.type).toBe('format')
  expect(STRATEGY_BY_ID['self-consistency']!.type).toBe('reasoning')
})
