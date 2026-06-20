import { z } from 'zod'

// Per-skill variant tags: variantId -> strategyId[].
export const variantStrategiesSchema = z.record(z.array(z.string()))
export type VariantStrategies = z.infer<typeof variantStrategiesSchema>
export function parseVariantStrategies(raw: unknown): VariantStrategies { return variantStrategiesSchema.parse(raw) }

// One sweep-ledger row: a variant's aggregate score for a (skill, model).
export const ledgerRowSchema = z.object({
  run_id: z.string(),
  skill: z.string(),
  model: z.string(),
  variant: z.string(),
  mean: z.number(),
  stdev: z.number(),
  runs: z.number().int(),
  frozen_at: z.string(),
})
export type LedgerRow = z.infer<typeof ledgerRowSchema>
export function parseLedgerRow(raw: unknown): LedgerRow { return ledgerRowSchema.parse(raw) }

// The ledger is shared by several writers: sweep rows (no `kind`) interleave with frontier rows
// (`kind: "composition-frontier"` etc.). Consumers of sweep rows must skip the others instead of
// crashing on the committed file.
export interface SweepRowReadResult { rows: LedgerRow[]; skippedNonSweep: number; skippedMalformed: number }
export function readSweepRows(lines: string[]): SweepRowReadResult {
  const rows: LedgerRow[] = []
  let skippedNonSweep = 0
  let skippedMalformed = 0
  for (const line of lines) {
    let raw: unknown
    try { raw = JSON.parse(line) } catch { skippedMalformed++; continue }
    const parsed = ledgerRowSchema.safeParse(raw)
    if (parsed.success) { rows.push(parsed.data); continue }
    if (raw !== null && typeof raw === 'object' && typeof (raw as Record<string, unknown>).kind === 'string') {
      skippedNonSweep++
    } else {
      skippedMalformed++
    }
  }
  return { rows, skippedNonSweep, skippedMalformed }
}

// One harvested (strategy, model) effect.
export const strategyEffectSchema = z.object({
  strategy: z.string(),
  type: z.string(),
  model: z.string(),
  effect: z.number(),
  confidence: z.enum(['observational', 'ablation']),
  n: z.number().int(),
  contexts: z.array(z.string()),
})
export type StrategyEffect = z.infer<typeof strategyEffectSchema>
export function parseStrategyEffect(raw: unknown): StrategyEffect { return strategyEffectSchema.parse(raw) }
