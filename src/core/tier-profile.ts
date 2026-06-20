import { z } from 'zod'

export const tierResultSchema = z.object({
  tier: z.string(),
  mean: z.number(),
  n: z.number(),
  ci_vs_top: z.object({ lo: z.number(), hi: z.number() }),
  outcome: z.enum(['winner', 'tie', 'underpowered', 'continue']),
})

export const tierProfileSchema = z.object({
  skillId: z.string(),
  variant: z.string(),
  top_tier: z.string(),
  status: z.enum(['certified', 'top_only', 'uncertified_saturated']),
  certified_tier: z.string().nullable(),
  perTier: z.array(tierResultSchema),
  n_final: z.number(),
  frozen_at: z.string(),
})
export type TierProfile = z.infer<typeof tierProfileSchema>

export function parseTierProfile(raw: unknown): TierProfile {
  return tierProfileSchema.parse(raw)
}
