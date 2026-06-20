// tests/core/style.test.ts
import { test, expect } from 'vitest'
import { defineStyle } from '../../src/core/style'

test('defineStyle stamps kind and carries its fields', () => {
  const s = defineStyle({ id: 'caveman', direction: 'prompt', instruction: 'terse', description: 'd' })
  expect(s.kind).toBe('style')
  expect(s.id).toBe('caveman')
  expect(s.direction).toBe('prompt')
  expect(s.instruction).toBe('terse')
})
