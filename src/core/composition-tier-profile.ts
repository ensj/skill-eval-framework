import { z } from 'zod'

export const compositionTierProfileSchema = z.object({
  composition: z.string(),
  assignment: z.record(z.string()),
  status: z.enum(['sufficient', 'all_opus', 'best_insufficient']),
  e2e: z.object({
    outcome: z.enum(['winner', 'tie', 'underpowered', 'continue']),
    ci: z.object({ lo: z.number(), hi: z.number() }),
    allOpusMean: z.number(),
    heteroMean: z.number(),
  }),
  escalations: z.array(z.object({ step: z.string(), from: z.string(), to: z.string() })),
  n_final: z.number(),
  frozen_at: z.string(),
})
export type CompositionTierProfile = z.infer<typeof compositionTierProfileSchema>

export function parseCompositionTierProfile(raw: unknown): CompositionTierProfile {
  return compositionTierProfileSchema.parse(raw)
}
