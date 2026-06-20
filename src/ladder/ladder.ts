import type { LeaderRow } from '../sweep/aggregate'
import type { RungRecord, ModelProfile } from '../core/model-profile'

// Model tiers, cheapest → most expensive. The ladder climbs in this order and stops at the first sufficient.
export const MODEL_TIERS = ['haiku', 'sonnet', 'opus'] as const
export type ModelTier = typeof MODEL_TIERS[number]

// The winner handed to a rung. The adaptive sweep (v2) returns a WinnerRecord whose winning mean
// lives in `score` (plus an `outcome`); legacy v1 rungs passed a LeaderRow whose mean lives in `mean`.
// Accept both: read `score ?? mean`.
export interface RungWinner {
  variant: string
  stdev: number
  score?: number   // v2 WinnerRecord: the winning variant's mean
  mean?: number    // v1 LeaderRow fallback
  outcome?: 'winner' | 'tie' | 'inconclusive_saturated' | 'underpowered'
}

// One climbed rung's raw inputs, taken straight from the sweep result for that tier.
export interface SweepRung {
  model: string
  leaderboard: LeaderRow[]     // sorted desc by mean (buildLeaderboard)
  winner: RungWinner | null    // sweep winner record (null when no variant is stable)
}

// A rung is sufficient iff the sweep produced a winner whose mean clears the bar AND the sweep's
// outcome (when present, v2) is a real verdict — 'winner' or 'tie'. Underpowered/saturated sweeps
// still return a non-null record but must not graduate a tier. A winner with neither score nor
// mean keeps winner_mean undefined; parseModelProfile rejects that downstream (never a silent pass).
export function rungResult(r: SweepRung, successBar: number): RungRecord {
  const top = r.leaderboard[0]
  const top_mean = top ? top.mean : 0
  const top_stdev = top ? top.stdev : 0
  if (r.winner) {
    const m = r.winner.score ?? r.winner.mean
    const verdictOk = r.winner.outcome === undefined || r.winner.outcome === 'winner' || r.winner.outcome === 'tie'
    return {
      model: r.model, winner: r.winner.variant, winner_mean: m, stdev: r.winner.stdev,
      top_mean, top_stdev, sufficient: m !== undefined && m >= successBar && verdictOk,
    }
  }
  return { model: r.model, winner: null, top_mean, top_stdev, sufficient: false }
}

export function buildModelProfile(
  skill_id: string, success_bar: number, variance_ceiling: number, rungs: SweepRung[],
): ModelProfile {
  const ladder = rungs.map((r) => rungResult(r, success_bar))
  const lives = ladder.find((x) => x.sufficient)
  return { skill_id, success_bar, variance_ceiling, ladder, lives_at: lives ? lives.model : null }
}
