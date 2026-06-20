// Per-model API pricing, USD per 1M tokens (input / output). Source: claude-api skill, 2026-06.
// Keyed by model family prefix so dated ids (e.g. claude-haiku-4-5-20251001) resolve.
export interface Price { input: number; output: number }

const PRICING: Array<{ prefix: string; price: Price }> = [
  { prefix: 'claude-opus-4', price: { input: 5, output: 25 } },
  { prefix: 'claude-sonnet-4', price: { input: 3, output: 15 } },
  { prefix: 'claude-haiku-4', price: { input: 1, output: 5 } },
]

export function priceFor(model: string): Price {
  const hit = PRICING.find((p) => model.startsWith(p.prefix))
  if (!hit) throw new Error(`pricing: unknown model '${model}' (no price prefix matches)`)
  return hit.price
}

// Dollar cost of one model call. The whole point: a Haiku token and an Opus token are NOT the
// same cost — ranking research methods on raw token counts (as the frontier did) is wrong when
// methods run on, or mix, different tiers. Always weight tokens by the model that produced them.
export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = priceFor(model)
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000
}

// Sum dollar cost across a composition's steps, each potentially on a different model tier.
// This is why cost must be accumulated per-step: a verify-heavy method whose steps sit on Haiku
// can be cheaper in dollars than a leaner method that puts one step on Opus.
export interface StepUsage { model: string; inputTokens: number; outputTokens: number }
export function methodCostUsd(steps: readonly StepUsage[]): number {
  return steps.reduce((sum, s) => sum + costUsd(s.model, s.inputTokens, s.outputTokens), 0)
}
