import { z } from 'zod'
import { defineSkill } from '../../core/skill'

// The context-saving leaf: one source in, a compact distillate out. Run per-source
// under fanout so the orchestrator never holds raw page text.
export const input = z.object({
  question: z.string().min(1),
  source: z.object({
    title: z.string().min(1),
    url: z.string().min(1),
    published: z.string().optional(),
    content: z.string().min(1),
  }),
})
export const output = z.object({
  relevant: z.boolean(),
  relevance: z.number().min(0).max(1),
  credibility: z.number().min(0).max(1),
  url: z.string().min(1),            // echo the source url so downstream claims stay citable
  published: z.string().optional(),
  claims: z.array(z.object({
    text: z.string().min(1),
    supports: z.string().optional(), // which sub-question this claim answers
  })),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const distillSource = defineSkill({
  id: 'distill-source', input, output,
  artifacts: [{ name: 'distillate.json', schemaRef: 'output' }],
})
