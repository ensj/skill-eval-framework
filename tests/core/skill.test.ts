import { test, expect } from 'vitest'
import { z } from 'zod'
import { defineSkill } from '../../src/core/skill'

test('defineSkill captures id, schemas, and default empty artifacts', () => {
  const input = z.object({ q: z.string() })
  const output = z.object({ a: z.string() })
  const s = defineSkill({ id: 'echo', input, output })
  expect(s.id).toBe('echo')
  expect(s.input).toBe(input)
  expect(s.output).toBe(output)
  expect(s.artifacts).toEqual([])
})

test('defineSkill keeps declared artifacts', () => {
  const s = defineSkill({
    id: 'writer', input: z.object({}), output: z.object({}),
    artifacts: [{ name: 'out.json', schemaRef: 'output' }],
  })
  expect(s.artifacts).toEqual([{ name: 'out.json', schemaRef: 'output' }])
})
