import { z } from 'zod'
import { defineSkill } from '../../core/skill'

export const input = z.object({
  claim: z.string().min(1),
  evidence: z.array(z.object({
    url: z.string().min(1),
    excerpt: z.string().min(1),
    published: z.string().optional(),
    credibility: z.number().min(0).max(1).optional(), // source quality; conflicts resolved by it
  })),
})
export const output = z.object({
  claim: z.string().min(1),                // echo the claim so the synthesizer can attribute it
  verdict: z.enum(['supported', 'refuted', 'unverified']),
  confidence: z.number().min(0).max(1),
  corroboration: z.number().int().min(0),  // count of independent sources that agree
  citations: z.array(z.string()),          // urls that back the verdict (subset of evidence)
  notes: z.string().min(1),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const verifyClaim = defineSkill({
  id: 'verify-claim', input, output,
  artifacts: [{ name: 'verdict.json', schemaRef: 'output' }],
})
