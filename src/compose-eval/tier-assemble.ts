import { decide } from '../sweep/sequential'

// Pure tier-assignment logic for SP2. Consumes SP1 tier-profiles (a lite view of them).
export interface TierProfileLite {
  status: 'certified' | 'top_only' | 'uncertified_saturated'
  certified_tier: string | null
  perTier: Array<{ tier: string; ci_vs_top: { lo: number; hi: number } }>
}
export type Assignment = Record<string, string>   // alias -> tier
export interface Escalation { assignment: Assignment; step: string; from: string; to: string }

function tierIndex(tiers: string[], t: string): number { return tiers.indexOf(t) }

export function allAtTop(assignment: Assignment, tiers: string[]): boolean {
  const top = tiers[tiers.length - 1]!
  return Object.values(assignment).every((t) => t === top)
}

// Each step starts at its SP1-certified tier; anything not certified (top_only / uncertified / missing) -> top.
export function floorAssignment(
  aliases: string[], profiles: Record<string, TierProfileLite | undefined>, tiers: string[],
): Assignment {
  const top = tiers[tiers.length - 1]!
  const a: Assignment = {}
  for (const alias of aliases) {
    const p = profiles[alias]
    a[alias] = (p && p.status === 'certified' && p.certified_tier) ? p.certified_tier : top
  }
  return a
}

// How close a step's tie-CI (at its current tier) gets to a real gap — higher = more fragile tie.
function fragility(p: TierProfileLite | undefined, tier: string): number {
  const e = p?.perTier.find((x) => x.tier === tier)
  return e ? Math.max(Math.abs(e.ci_vs_top.lo), Math.abs(e.ci_vs_top.hi)) : 0
}

// Bump the non-top step with the largest tier gap from top; tie-break by higher fragility. null if all at top.
export function escalate(
  assignment: Assignment, profiles: Record<string, TierProfileLite | undefined>, tiers: string[],
): Escalation | null {
  const top = tiers[tiers.length - 1]!
  let best: { alias: string; gap: number; frag: number } | null = null
  for (const alias of Object.keys(assignment)) {
    const cur = assignment[alias]!
    if (cur === top) continue
    const gap = tierIndex(tiers, top) - tierIndex(tiers, cur)
    const frag = fragility(profiles[alias], cur)
    if (!best || gap > best.gap || (gap === best.gap && frag > best.frag)) best = { alias, gap, frag }
  }
  if (!best) return null
  const from = assignment[best.alias]!
  const to = tiers[tierIndex(tiers, from) + 1]!
  return { assignment: { ...assignment, [best.alias]: to }, step: best.alias, from, to }
}

export interface DecisionInput {
  allOpusRows: Array<{ case: string; seed: number; score: number }>
  heteroRows: Array<{ case: string; seed: number; score: number }>
  assignment: Assignment
  profiles: Record<string, TierProfileLite | undefined>
  tiers: string[]
  epsilon?: number
  target?: number
  force_final?: boolean
  bootstrap?: { B?: number; seed?: number; alpha?: number }
}
export interface Decision {
  action: 'ship' | 'escalate' | 'need_seeds' | 'stop'
  status?: 'sufficient' | 'all_opus' | 'best_insufficient'
  nextAssignment?: Assignment
  escalation?: { step: string; from: string; to: string }
  e2e: { outcome: string; ci: { lo: number; hi: number }; allOpusMean: number; heteroMean: number }
}

function dmean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 }

// Map an e2e measurement to the next action. tie OR hetero-wins -> ship (no loss vs the best);
// all-opus-wins or underpowered -> escalate; indecisive-and-not-final -> need more seeds.
export function assembleDecision(inp: DecisionInput): Decision {
  const rows = [
    ...inp.allOpusRows.map((r) => ({ variant: 'all_opus', ...r })),
    ...inp.heteroRows.map((r) => ({ variant: 'hetero', ...r })),
  ]
  const allOpusMean = dmean(inp.allOpusRows.map((r) => r.score))
  const heteroMean = dmean(inp.heteroRows.map((r) => r.score))
  const d = decide({
    rows, variantIds: ['all_opus', 'hetero'], epsilon: inp.epsilon ?? 0.05,
    budgetExhausted: false, nMaxReached: !!inp.force_final, saturated: false, bootstrap: inp.bootstrap,
  })
  const e2e = { outcome: d.outcome, ci: d.ci ? { lo: d.ci.lo, hi: d.ci.hi } : { lo: 0, hi: 0 }, allOpusMean, heteroMean }

  if (inp.target != null && allOpusMean < inp.target) return { action: 'stop', status: 'best_insufficient', e2e }
  if (d.outcome === 'tie' || (d.outcome === 'winner' && d.top === 'hetero')) {
    return { action: 'ship', status: allAtTop(inp.assignment, inp.tiers) ? 'all_opus' : 'sufficient', e2e }
  }
  if (d.outcome === 'continue') return { action: 'need_seeds', e2e }
  const esc = escalate(inp.assignment, inp.profiles, inp.tiers)   // all-opus-wins or underpowered
  if (esc === null) return { action: 'ship', status: 'all_opus', e2e }
  return { action: 'escalate', nextAssignment: esc.assignment, escalation: { step: esc.step, from: esc.from, to: esc.to }, e2e }
}
