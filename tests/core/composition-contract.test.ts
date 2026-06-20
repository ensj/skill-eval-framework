import { test, expect } from 'vitest'
import { z } from 'zod'
import { defineCompositionContract } from '../../src/core/composition-contract'

test('defineCompositionContract carries id/input/output/rubric', () => {
  const c = defineCompositionContract({
    id: 'research',
    input: z.object({ question: z.string() }),
    output: z.object({ report_markdown: z.string() }),
    rubric: 'grade accuracy and coverage',
  })
  expect(c.kind).toBe('composition-contract')
  expect(c.id).toBe('research')
  expect(c.input.parse({ question: 'q' })).toEqual({ question: 'q' })
  expect(c.rubric).toContain('accuracy')
})
