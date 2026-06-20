// Tier-equivalence selection. PURE, IMPORT-FREE, function-declared so it inlines safely beside
// aggregate/sequential/saturation. Consumes already-computed decide() results per tier.
export type DecideOutcome = 'winner' | 'tie' | 'underpowered' | 'continue' | 'inconclusive_saturated'
export type TierVerdict = 'certify' | 'eliminate' | 'undecided'
export type LadderStatus = 'certified' | 'top_only' | 'uncertified_saturated' | 'continue'
export interface LadderResult { status: LadderStatus; certifiedTier: string | null }

// Map one cheaper tier's decide([top, tier]) result to a verdict.
// tie -> certify; winner && winner==tier -> certify (tier is at least as good as top);
// winner && winner==top -> eliminate; underpowered|continue -> undecided.
export function tierVerdict(outcome: DecideOutcome, decideTop: string | null, tier: string, _topTier: string): TierVerdict {
  if (outcome === 'tie') return 'certify'
  if (outcome === 'winner') return decideTop === tier ? 'certify' : 'eliminate'
  return 'undecided'
}

// Pick the cheapest tier that certifies. orderedCheaperTiers is cheapest-first. A cheaper tier that
// is still 'undecided' blocks certifying a pricier one (it might yet certify) -> status 'continue'.
export function selectTier(
  orderedCheaperTiers: string[],
  saturatedAtTop: boolean,
  verdictByTier: Record<string, TierVerdict>,
  topTier: string,
): LadderResult {
  if (saturatedAtTop) return { status: 'uncertified_saturated', certifiedTier: topTier }
  for (const t of orderedCheaperTiers) {
    const v = verdictByTier[t]
    if (v === 'certify') return { status: 'certified', certifiedTier: t }
    if (v === 'eliminate') continue
    return { status: 'continue', certifiedTier: null }   // undecided (or missing) -> gather more
  }
  return { status: 'top_only', certifiedTier: topTier }
}
