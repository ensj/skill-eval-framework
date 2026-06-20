export interface Row { variant: string; case: string; seed: number; score: number }
export interface LeaderRow { variant: string; mean: number; stdev: number; runs: number; expected: number }

export function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 }
export function stdev(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}
export function buildLeaderboard(rows: Row[], variantIds: string[], expected: number): LeaderRow[] {
  return variantIds.map((v) => {
    const vs = rows.filter((r) => r.variant === v).map((r) => r.score)
    return { variant: v, mean: mean(vs), stdev: stdev(vs), runs: vs.length, expected }
  }).sort((a, b) => b.mean - a.mean)
}
export function selectWinner(lb: LeaderRow[], ceiling: number): LeaderRow | null {
  const eligible = lb.filter((l) => l.runs === l.expected && l.stdev <= ceiling)
  return eligible.length ? eligible.sort((a, b) => b.mean - a.mean || a.stdev - b.stdev)[0]! : null
}

// Linear (seq/compose) prediction: independence lower bound μ_pred = ∏ winner means.
export function predictedMean(winnerMeans: number[]): number { return winnerMeans.reduce((a, b) => a * b, 1) }
export function deltaPredicted(measuredMean: number, winnerMeans: number[]): number {
  return measuredMean - predictedMean(winnerMeans)
}

// ---- Gate 2: discrimination & grading (inlined into the frozen sweep; keep import-free) ----
export type Grade = 'rejected' | 'saturated' | 'underpowered' | 'discriminating' | 'calibrated'

export interface GradeThresholds { dMin: number; muCeiling: number }
export const DEFAULT_GRADE_THRESHOLDS: GradeThresholds = { dMin: 0.3, muCeiling: 0.85 }

export interface GradeResult { grade: Grade; discrimination: number; winnerMean: number; reasons: string[] }

// D = best variant mean − worst variant mean. `lb` is sorted desc by mean (buildLeaderboard).
export function discrimination(lb: LeaderRow[]): number {
  if (lb.length === 0) return 0
  return lb[0]!.mean - lb[lb.length - 1]!.mean
}

// A case "has spread" when its scores actually vary: per-case stdev >= 0.05. The old rule
// ("cross-variant p strictly in (0,1)") was binary pass-rate semantics — under continuous judge
// scores a constant 0.7 counted as spread, making the check near-vacuous.
export function caseHasSpread(rows: Row[]): boolean {
  const byCase = new Map<string, number[]>()
  for (const r of rows) {
    const a = byCase.get(r.case) ?? []
    a.push(r.score); byCase.set(r.case, a)
  }
  for (const scores of byCase.values()) {
    if (stdev(scores) >= 0.05) return true
  }
  return false
}

export function grade(lb: LeaderRow[], rows: Row[], t: GradeThresholds = DEFAULT_GRADE_THRESHOLDS): GradeResult {
  const d = discrimination(lb)
  const winnerMean = lb.length ? lb[0]!.mean : 0
  const reasons: string[] = []
  const spread = caseHasSpread(rows)
  const discriminates = d >= t.dMin && spread
  if (!discriminates) {
    if (d < t.dMin) reasons.push(`D=${d.toFixed(3)} < ${t.dMin} — variants do not separate`)
    if (!spread) reasons.push(`no case with per-case stdev >= 0.05 — ceiling/floor item`)
    return { grade: 'rejected', discrimination: d, winnerMean, reasons }
  }
  if (winnerMean > 0 && winnerMean <= t.muCeiling) {
    return { grade: 'calibrated', discrimination: d, winnerMean, reasons }
  }
  reasons.push(`winner mean ${winnerMean.toFixed(3)} not in (0, ${t.muCeiling}] — A/B-usable but not composition-calibrated`)
  return { grade: 'discriminating', discrimination: d, winnerMean, reasons }
}
