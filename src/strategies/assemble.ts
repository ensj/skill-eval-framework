import { STRATEGY_BY_ID } from './index'

// Turn a base task prompt + a set of strategy ids into one variant prompt by appending each
// strategy's fragment in canonical slot order. This is the bridge from the strategy registry to a
// sweepable variant set: a wide, diverse set of variants is what lets eval-sweep actually
// discriminate (three near-identical "good" prompts saturate; a registry-spanning set does not).
export function assembleVariant(base: string, strategyIds: readonly string[]): string {
  const frags = strategyIds
    .map((id) => {
      const s = STRATEGY_BY_ID[id]
      if (!s) throw new Error(`assembleVariant: unknown strategy '${id}'`)
      return s
    })
    .sort((a, b) => a.slot - b.slot)
    .map((s) => s.fragment)
  return frags.length === 0 ? base : `${base}\n\n${frags.join('\n')}`
}

// Stable, readable variant id from a strategy combo: 'baseline' for none, else slot-sorted ids.
export function variantId(strategyIds: readonly string[]): string {
  if (strategyIds.length === 0) return 'baseline'
  return strategyIds
    .map((id) => {
      const s = STRATEGY_BY_ID[id]
      if (!s) throw new Error(`variantId: unknown strategy '${id}'`)
      return s
    })
    .sort((a, b) => a.slot - b.slot)
    .map((s) => s.id)
    .join('+')
}

// A spread of variants to sweep: baseline, every single strategy on its own, and any explicit
// combos requested. Each entry is { id, prompt, strategies } — strategies feeds variant-strategies
// tagging so strategy-harvest can later attribute effects.
export function variantSet(
  base: string,
  opts: { singles?: readonly string[]; combos?: readonly (readonly string[])[] } = {},
): Array<{ id: string; prompt: string; strategies: string[] }> {
  const out: Array<{ id: string; prompt: string; strategies: string[] }> = [
    { id: 'baseline', prompt: assembleVariant(base, []), strategies: [] },
  ]
  for (const id of opts.singles ?? []) {
    out.push({ id: variantId([id]), prompt: assembleVariant(base, [id]), strategies: [id] })
  }
  for (const combo of opts.combos ?? []) {
    out.push({ id: variantId(combo), prompt: assembleVariant(base, combo), strategies: [...combo] })
  }
  return out
}
