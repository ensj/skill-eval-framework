import { test, expect } from 'vitest'
import { classifyText, input, output } from '../../src/skills/classify-text/contract'
test('contract id + round-trips a valid classification', () => {
  expect(classifyText.id).toBe('classify-text')
  expect(output.parse({ category: 'question', confidence: 0.9, rationale: 'ends with ?' }).category).toBe('question')
})
test('rejects unknown category and out-of-range confidence', () => {
  expect(() => output.parse({ category: 'poem', confidence: 0.5, rationale: 'x' })).toThrow()
  expect(() => output.parse({ category: 'question', confidence: 2, rationale: 'x' })).toThrow()
})
test('input requires text', () => { expect(() => input.parse({})).toThrow() })
