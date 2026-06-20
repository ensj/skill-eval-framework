import { z } from 'zod'
import { defineSkill } from '../../core/skill'
import { output as verifyOutput } from '../verify-claim/contract'

// Self-consistency reducer: given N independent verify-claim verdicts on the SAME claim, return the
// consensus. `agreement` is the fraction of samples that picked the consensus verdict.
export const input = z.array(verifyOutput).min(1)
export const output = z.object({
  verdict: z.enum(['supported', 'refuted', 'unverified']),
  confidence: z.number().min(0).max(1),
  agreement: z.number().min(0).max(1),
  notes: z.string().min(1),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const majorityVerdict = defineSkill({
  id: 'majority-verdict', input, output,
  artifacts: [{ name: 'consensus.json', schemaRef: 'output' }],
})
