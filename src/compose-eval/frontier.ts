import type { MethodResult, CompositionProfile } from '../core/composition-profile'

// Cost axis = dollars (cost_usd) when EVERY method reports it — the correct, model-weighted unit.
// Falls back to mean tokens only when cost_usd is absent. Raw tokens mis-rank methods that run on,
// or mix, different model tiers (a Haiku token ≠ an Opus token), so cost_usd wins when available.
// Better = higher quality AND lower cost.
function costAxis(methods: MethodResult[]): (m: MethodResult) => number {
  const allUsd = methods.length > 0 && methods.every((m) => typeof m.cost_usd === 'number')
  return allUsd ? (m) => m.cost_usd! : (m) => m.cost_tokens
}

// A method is Pareto-optimal if no OTHER method dominates it (>= quality AND <= cost, strict on one).
export function paretoSet(methods: MethodResult[]): string[] {
  const cost = costAxis(methods)
  return methods
    .filter((m) => !methods.some((o) =>
      o.method !== m.method &&
      o.quality_mean >= m.quality_mean && cost(o) <= cost(m) &&
      (o.quality_mean > m.quality_mean || cost(o) < cost(m))))
    .map((m) => m.method)
}

// Among methods within `budget` (same unit as the active cost axis — dollars when all methods
// report cost_usd, else tokens), highest quality_mean; ties broken by lower cost.
export function qualityAtBudget(methods: MethodResult[], budget: number): string | null {
  const cost = costAxis(methods)
  const eligible = methods.filter((m) => cost(m) <= budget)
  if (!eligible.length) return null
  return eligible.slice().sort((a, b) => b.quality_mean - a.quality_mean || cost(a) - cost(b))[0]!.method
}

// Highest quality per unit cost (dollars when available, else tokens).
export function qualityPerCost(methods: MethodResult[]): string | null {
  if (!methods.length) return null
  const cost = costAxis(methods)
  return methods.slice().sort((a, b) => (b.quality_mean / cost(b)) - (a.quality_mean / cost(a)))[0]!.method
}

export function buildCompositionProfile(
  contract_id: string,
  methods: MethodResult[],
  opts: { effectiveness_fn: 'quality_at_budget' | 'quality_per_cost'; budget_tokens?: number },
): CompositionProfile {
  const pareto = paretoSet(methods)
  let winner: string | null = null
  let budget_tokens: number | null = null
  if (opts.effectiveness_fn === 'quality_at_budget') {
    budget_tokens = opts.budget_tokens ?? null
    winner = budget_tokens != null ? qualityAtBudget(methods, budget_tokens) : null
  } else {
    winner = qualityPerCost(methods)
  }
  return { contract_id, effectiveness_fn: opts.effectiveness_fn, budget_tokens, methods, pareto, winner }
}
