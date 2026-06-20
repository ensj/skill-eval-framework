import { z } from 'zod'

// One climbed rung. `winner` is the stable selectWinner variant (null if none stable); winner_mean/stdev
// are present iff winner != null. top_mean/top_stdev are the best-by-mean variant, for context.
export const rungRecordSchema = z.object({
  model: z.string(),
  winner: z.string().nullable(),
  winner_mean: z.number().optional(),
  stdev: z.number().optional(),
  top_mean: z.number(),
  top_stdev: z.number(),
  sufficient: z.boolean(),
}).refine(
  (r) => r.winner === null || r.winner_mean !== undefined,
  { message: 'winner_mean is required when winner is non-null' },
)
export type RungRecord = z.infer<typeof rungRecordSchema>

export const modelProfileSchema = z.object({
  skill_id: z.string(),
  success_bar: z.number(),
  variance_ceiling: z.number(),
  ladder: z.array(rungRecordSchema),
  lives_at: z.string().nullable(),
})
export type ModelProfile = z.infer<typeof modelProfileSchema>

export function parseModelProfile(raw: unknown): ModelProfile {
  return modelProfileSchema.parse(raw)
}
