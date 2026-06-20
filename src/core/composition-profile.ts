import { z } from 'zod'

// The llm_judge returns subscores only — the harness computes overall as the unweighted mean.
// This mirrors brief-metrics.ts grounding: the LLM must not do numeric aggregation (+39.6% agreement).
export const qualityScoreSchema = z.object({
  subscores: z.object({
    accuracy: z.number().min(0).max(1),
    coverage: z.number().min(0).max(1),
    citations: z.number().min(0).max(1),
    freshness: z.number().min(0).max(1),
  }),
  justification: z.string().min(1),
}).transform((v) => ({
  ...v,
  // Harness-computed overall: unweighted mean of the four subscores.
  overall: (v.subscores.accuracy + v.subscores.coverage + v.subscores.citations + v.subscores.freshness) / 4,
}))
export type QualityScore = z.infer<typeof qualityScoreSchema>
export function parseQualityScore(raw: unknown): QualityScore { return qualityScoreSchema.parse(raw) }

// Per-method aggregate across tasks × seeds.
export const methodResultSchema = z.object({
  method: z.string(),
  tags: z.record(z.string()),
  quality_mean: z.number(),
  quality_stdev: z.number(),
  cost_agents: z.number(),   // mean agents per run
  cost_tokens: z.number(),   // mean subagent tokens per run (model-blind; legacy cost axis)
  cost_usd: z.number().optional(), // mean USD per run (model-weighted; preferred cost axis when present)
  runs: z.number().int(),
})
export type MethodResult = z.infer<typeof methodResultSchema>

export const compositionProfileSchema = z.object({
  contract_id: z.string(),
  effectiveness_fn: z.enum(['quality_at_budget', 'quality_per_cost']),
  budget_tokens: z.number().nullable(),
  methods: z.array(methodResultSchema),
  pareto: z.array(z.string()),
  winner: z.string().nullable(),
})
export type CompositionProfile = z.infer<typeof compositionProfileSchema>
export function parseCompositionProfile(raw: unknown): CompositionProfile { return compositionProfileSchema.parse(raw) }
