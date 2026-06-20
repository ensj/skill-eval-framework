import { z } from 'zod'
import { defineSkill } from '../../core/skill'

export const input = z.object({
  question: z.string().min(1),
  today: z.string().min(1),
  verified_claims: z.array(z.object({
    claim: z.string().min(1),
    verdict: z.enum(['supported', 'refuted', 'unverified']),
    confidence: z.number().min(0).max(1),
    citations: z.array(z.string()).optional(),
  })).min(1),
})
export const output = z.object({
  report_markdown: z.string().min(1),
  citations: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  gaps: z.array(z.string()),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const synthesizeBrief = defineSkill({
  id: 'synthesize-brief', input, output,
  artifacts: [{ name: 'brief.json', schemaRef: 'output' }],
})
