import { z } from 'zod'
import { defineSkill } from '../../core/skill'

export const input = z.object({ text: z.string().min(1) })
export const output = z.object({
  category:   z.enum(['question', 'instruction', 'narrative']),
  confidence: z.number().min(0).max(1),
  rationale:  z.string().min(1),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const classifyText = defineSkill({
  id: 'classify-text', input, output,
  artifacts: [{ name: 'classification.json', schemaRef: 'output' }],
})
