import { z } from 'zod'
import { defineSkill } from '../../core/skill'

export const input = z.object({
  question: z.string().min(1),
  today: z.string().min(1), // ISO date — anchors recency judgements
})
export const output = z.object({
  sub_questions: z.array(z.string().min(1)).min(1),
  search_queries: z.array(z.string().min(1)).min(2),
  freshness: z.enum(['breaking', 'recent', 'stable']),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const decomposeQuestion = defineSkill({
  id: 'decompose-question', input, output,
  artifacts: [{ name: 'queries.json', schemaRef: 'output' }],
})
