import type { LedgerRow, VariantStrategies, StrategyEffect } from '../core/strategy-records'
import type { Strategy } from '../core/strategy'
import { mean } from '../sweep/aggregate'

function uniq<T>(xs: T[]): T[] { return [...new Set(xs)] }

// Observational effect of each strategy per model. Within each skill that has BOTH variants using the
// strategy and variants not using it (a contrast), effect_skill = mean(using) - mean(not). Pool (mean)
// across such skills. Strategies/models with no contrast anywhere are omitted (no signal).
export function harvestEffects(
  rows: LedgerRow[],
  tagsBySkill: Record<string, VariantStrategies>,
  strategies: Strategy[],
): StrategyEffect[] {
  const out: StrategyEffect[] = []
  const models = uniq(rows.map((r) => r.model))
  for (const model of models) {
    const modelSkills = uniq(rows.filter((r) => r.model === model).map((r) => r.skill))
    for (const strat of strategies) {
      const perSkill: number[] = []
      const contexts: string[] = []
      for (const skill of modelSkills) {
        const tags = tagsBySkill[skill]
        if (!tags) continue
        const skillRows = rows.filter((r) => r.model === model && r.skill === skill)
        const using = skillRows.filter((r) => (tags[r.variant] ?? []).includes(strat.id)).map((r) => r.mean)
        const notUsing = skillRows.filter((r) => !(tags[r.variant] ?? []).includes(strat.id)).map((r) => r.mean)
        if (!using.length || !notUsing.length) continue
        perSkill.push(mean(using) - mean(notUsing))
        contexts.push(skill)
      }
      if (!contexts.length) continue
      out.push({
        strategy: strat.id, type: strat.type, model,
        effect: mean(perSkill), confidence: 'observational', n: contexts.length, contexts,
      })
    }
  }
  return out
}
