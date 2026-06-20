import { z } from 'zod'
import { defineSkill } from '../../core/skill'

export const input = z.object({
  category: z.enum(['question', 'instruction', 'narrative']),
  text: z.string().min(1),
})
// Output IS a JSON-schema object for a structured response. Constrain enough to be checkable.
export const output = z.object({
  type: z.literal('object'),
  properties: z.record(z.any()).refine((p) => Object.keys(p).length >= 1, 'need ≥1 property'),
  required: z.array(z.string()),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const designOutputSchema = defineSkill({
  id: 'design-output-schema', input, output,
  artifacts: [{ name: 'schema.json', schemaRef: 'output' }],
})
