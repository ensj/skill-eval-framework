// tests/core/tokens.test.ts
import { test, expect } from 'vitest'
import { estimateTokens } from '../../src/core/tokens'

test('empty string is zero tokens', () => {
  expect(estimateTokens('')).toBe(0)
})

test('deterministic, known counts', () => {
  expect(estimateTokens('hello')).toBe(2)          // words=1, chars=5 -> max(1, ceil(5/4)=2) = 2
  expect(estimateTokens('one two three')).toBe(4)  // words=3, chars=13 -> max(3, ceil(13/4)=4) = 4
})

test('longer text never decreases the estimate', () => {
  expect(estimateTokens('abcdabcd')).toBeGreaterThanOrEqual(estimateTokens('abcd'))
})
