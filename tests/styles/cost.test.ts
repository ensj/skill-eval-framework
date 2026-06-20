// tests/styles/cost.test.ts
import { test, expect } from 'vitest'
import { promptCost, outputCost, runCost } from '../../src/styles/cost'

test('promptCost is the token estimate of the prompt', () => {
  expect(promptCost('hello')).toBe(2)
})

test('outputCost of an empty list is zero', () => {
  expect(outputCost([])).toBe(0)
})

test('outputCost is the mean token estimate across artifacts', () => {
  // 'hello' -> 2, 'one two three' -> 4 ; mean = 3
  expect(outputCost(['hello', 'one two three'])).toBe(3)
})

test('runCost = prompt tokens + mean output tokens', () => {
  expect(runCost('hello', ['hello', 'one two three'])).toBe(2 + 3)
})
