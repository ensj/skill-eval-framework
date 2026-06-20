import { test, expect } from 'vitest'
import { assembleVariant, variantId, variantSet } from '../../src/strategies/assemble'

test('assembleVariant appends fragments in slot order, baseline returns base unchanged', () => {
  expect(assembleVariant('BASE', [])).toBe('BASE')
  // self-critique slot 22 comes before structured-output slot 40, regardless of input order.
  const out = assembleVariant('BASE', ['structured-output', 'self-critique'])
  expect(out.startsWith('BASE\n\n')).toBe(true)
  const critiqueIdx = out.indexOf('critique')
  const structuredIdx = out.indexOf('structured shape')
  expect(critiqueIdx).toBeGreaterThan(-1)
  expect(structuredIdx).toBeGreaterThan(critiqueIdx) // slot 22 fragment precedes slot 40 fragment
})

test('assembleVariant throws on an unknown strategy id', () => {
  expect(() => assembleVariant('BASE', ['nope'])).toThrow(/unknown strategy/)
})

test('variantId is baseline for none and slot-sorted ids otherwise', () => {
  expect(variantId([])).toBe('baseline')
  expect(variantId(['structured-output', 'chain-of-thought'])).toBe('chain-of-thought+structured-output')
})

test('variantSet yields baseline + singles + combos with strategy tags', () => {
  const set = variantSet('BASE', { singles: ['chain-of-thought', 'few-shot'], combos: [['chain-of-thought', 'few-shot']] })
  expect(set.map((v) => v.id)).toEqual([
    'baseline',
    'chain-of-thought',
    'few-shot',
    'chain-of-thought+few-shot',
  ])
  expect(set[0]!.strategies).toEqual([])
  expect(set.at(-1)!.strategies).toEqual(['chain-of-thought', 'few-shot'])
  expect(set[1]!.prompt).toContain('step by step')
})
