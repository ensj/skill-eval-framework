import { test, expect } from 'vitest'
import { resolveWinnerVariant } from '../../src/packager/winner-variant'

test('resolves the winning variant when its prompt file exists', () => {
  expect(resolveWinnerVariant('v2-cot', ['v1-baseline.md', 'v2-cot.md'])).toBe('v2-cot')
})

test('throws instead of substituting another variant when the winner prompt is missing', () => {
  expect(() => resolveWinnerVariant('v2-cot', ['v1-baseline.md'])).toThrow(/v2-cot/)
})
