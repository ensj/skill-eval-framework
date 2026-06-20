import { test, expect } from 'vitest'
import { designOutputSchema, input, output } from '../../src/skills/design-output-schema/contract'
test('id + accepts a well-formed object schema', () => {
  expect(designOutputSchema.id).toBe('design-output-schema')
  const ok = output.parse({ type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] })
  expect(ok.type).toBe('object')
})
test('rejects non-object schema and missing properties/required', () => {
  expect(() => output.parse({ type: 'array', properties: {}, required: [] })).toThrow()
  expect(() => output.parse({ type: 'object' })).toThrow()
})
test('input requires category + text', () => { expect(() => input.parse({ category: 'question' })).toThrow() })
