// tests/styles/build.test.ts
import { test, expect } from 'vitest'
import { buildStyledPrompt } from '../../src/styles/build'

test('baseline returns the prompt unchanged', () => {
  expect(buildStyledPrompt('DO X', { id: 'baseline', direction: 'prompt', instruction: '' })).toBe('DO X')
})

test('output-side appends the style instruction under a Response style header', () => {
  const out = buildStyledPrompt('DO X', { id: 'bullet', direction: 'output', instruction: 'Bullets only.' })
  expect(out).toBe('DO X\n\n## Response style\nBullets only.')
})

test('prompt-side (non-baseline) throws — it needs the LLM rewriter', () => {
  expect(() => buildStyledPrompt('DO X', { id: 'caveman', direction: 'prompt', instruction: 'terse' })).toThrow()
})
