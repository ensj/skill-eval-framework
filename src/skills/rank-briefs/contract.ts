import { z } from 'zod'
import { defineSkill } from '../../core/skill'
import { output as briefOutput } from '../synthesize-brief/contract'

// Reranker for best-of-N: given the question and N candidate briefs (e.g. independent samples of
// synthesize-brief), pick the single best one. Takes the question via the scope (a compose `.step`,
// not a fanin) so it can judge candidates against what was actually asked. Output reuses the brief
// shape (single source) so it slots in wherever a brief is expected.
export const input = z.object({
  question: z.string().min(1),
  candidates: z.array(briefOutput).min(1),
})
export const output = briefOutput
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const rankBriefs = defineSkill({
  id: 'rank-briefs', input, output,
  artifacts: [{ name: 'brief.json', schemaRef: 'output' }],
})
