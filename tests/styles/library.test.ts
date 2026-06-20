// tests/styles/library.test.ts
import { test, expect } from 'vitest'
import { STYLES, STYLE_BY_ID } from '../../src/styles/index'

test('library indexes the seed styles by id', () => {
  expect(STYLE_BY_ID['baseline']?.id).toBe('baseline')
  expect(STYLE_BY_ID['caveman']?.direction).toBe('prompt')
  expect(STYLE_BY_ID['bullet']?.direction).toBe('output')
  expect(STYLES.length).toBeGreaterThanOrEqual(5)
})

test('every library entry is a Style', () => {
  for (const s of STYLES) expect(s.kind).toBe('style')
})
