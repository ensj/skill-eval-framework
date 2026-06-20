// Sequential decision core for the adaptive sweep. PURE and IMPORT-FREE: this file is transpiled
// and inlined verbatim into patterns/eval-sweep.js, where imports and Math.random are banned.
// Uses `function` declarations (legal JS redeclaration) so inlining beside aggregate.ts/saturation.ts
// cannot cause a top-level `const` collision. Defines its own `mean` for the same reason.
export interface Row { variant: string; case: string; seed: number; score: number }
// nPairs is the matched (case,seed) pair count behind the interval — the effective n.
export interface CI { lo: number; hi: number; halfWidth: number; meanDiff: number; nPairs: number }
export type Outcome = 'winner' | 'tie' | 'inconclusive_saturated' | 'underpowered' | 'continue'
export interface DecideInput {
  rows: Row[]
  variantIds: string[]
  epsilon?: number
  minPairs?: number
  budgetExhausted: boolean
  nMaxReached: boolean
  saturated: boolean
  // Family size override: when the CALLER runs several decide() calls over the same data (e.g. the
  // tier ladder comparing each cheaper tier vs top), variantIds.length under-counts the family.
  comparisons?: number
  // Planned number of sequential looks (rounds of decide() over growing data). The SIGNIFICANCE
  // check spends alpha uniformly across them — Bonferroni union bound — because re-testing at
  // fixed alpha every look inflates the false-winner rate (measured 6.7% vs nominal 5% by
  // tests/sweep/calibration.test.ts before this fix). Default 1 = single-look (legacy) behavior.
  looks?: number
  bootstrap?: { B?: number; seed?: number; alpha?: number }
}
export interface Decision { outcome: Outcome; ci: CI | null; top: string | null; runnerUp: string | null }

function seqMean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 }

// mulberry32 — deterministic PRNG; Math.random is banned in the sandbox.
export function seededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// FNV-1a 32-bit over a string. Tuple dirs are named t<fnv1a(salt|variant|case|seed)> so the
// judge-visible artifact PATH cannot reveal which variant produced it (blinding). The salt comes
// from args and never appears in any judge-visible string, so the hash is not invertible by the
// judge even though variant ids are guessable.
export function fnv1a(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

// Matched (case,seed) paired diffs (winner − runner); unmatched rows drop out.
export function pairedDiffs(winnerRows: Row[], runnerRows: Row[]): number[] {
  const key = (r: Row) => `${r.case}#${r.seed}`
  const wMap = new Map<string, number>()
  for (const r of winnerRows) wMap.set(key(r), r.score)
  const diffs: number[] = []
  for (const r of runnerRows) {
    const w = wMap.get(key(r))
    if (w !== undefined) diffs.push(w - r.score)
  }
  return diffs
}

// Sorted bootstrap resample means of the diffs. Computed ONCE per decide() round; the
// significance and precision intervals are different quantile reads of the same resamples.
export function bootstrapMeans(diffs: number[], opts: { B?: number; seed?: number } = {}): number[] {
  const B = opts.B ?? 2000, seed = opts.seed ?? 12345
  if (B < 1) throw new Error(`bootstrapMeans: B must be >= 1 (got ${B})`)
  const rng = seededRng(seed)
  const means: number[] = []
  for (let b = 0; b < B; b++) {
    let s = 0
    for (let i = 0; i < diffs.length; i++) s += diffs[(rng() * diffs.length) | 0]!
    means.push(s / diffs.length)
  }
  means.sort((x, y) => x - y)
  return means
}

export function ciFromMeans(means: number[], meanDiff: number, nPairs: number, alpha: number): CI {
  const pick = (q: number) => means[Math.min(means.length - 1, Math.max(0, Math.floor(q * means.length)))]!
  const lo = pick(alpha / 2), hi = pick(1 - alpha / 2)
  return { lo, hi, halfWidth: (hi - lo) / 2, meanDiff, nPairs }
}

// Paired bootstrap of mean(winner − runner). Pairs are matched on (case, seed); unmatched drop out.
export function pairedBootstrap(winnerRows: Row[], runnerRows: Row[], opts: { B?: number; seed?: number; alpha?: number } = {}): CI {
  const diffs = pairedDiffs(winnerRows, runnerRows)
  // Degenerate: no (case,seed) overlap. NaN bounds fail every tie/winner comparison, so a
  // consumer that forgets to check nPairs cannot mint a verdict from no data.
  if (diffs.length === 0) return { lo: NaN, hi: NaN, halfWidth: NaN, meanDiff: NaN, nPairs: 0 }
  return ciFromMeans(bootstrapMeans(diffs, opts), seqMean(diffs), diffs.length, opts.alpha ?? 0.05)
}

// Precision-width sequential rule. Order is deliberate: saturated → evidence floor (minPairs) →
// TIE (practical equivalence) → WINNER (significance) → UNDERPOWERED (out of budget) → continue.
export function decide(inp: DecideInput): Decision {
  const eps = inp.epsilon ?? 0.05
  const minPairs = inp.minPairs ?? 5
  // A variant with zero rows has no evidence: it must not rank (seqMean([]) = 0 would let it
  // "tie" a measured variant via a degenerate CI).
  const ranked = inp.variantIds.map((v) => {
    const xs = inp.rows.filter((r) => r.variant === v).map((r) => r.score)
    return { v, mu: seqMean(xs), n: xs.length }
  }).filter((x) => x.n > 0).sort((a, b) => b.mu - a.mu)
  const top = ranked[0]?.v ?? null, runnerUp = ranked[1]?.v ?? null
  if (inp.saturated) return { outcome: 'inconclusive_saturated', ci: null, top, runnerUp }
  if (!top || !runnerUp) {
    return { outcome: inp.budgetExhausted || inp.nMaxReached ? 'underpowered' : 'continue', ci: null, top, runnerUp }
  }
  // Bonferroni-style widening over the comparison family (winner's-curse mitigation). The family is
  // (k−1) for a single multi-variant sweep, or caller-supplied when one decide() per pair is run.
  const m = inp.comparisons ?? Math.max(1, inp.variantIds.length - 1)
  if (inp.comparisons !== undefined && (!Number.isInteger(inp.comparisons) || inp.comparisons < 1)) {
    throw new Error(`decide: comparisons must be a positive integer (got ${inp.comparisons})`)
  }
  const alpha = (inp.bootstrap?.alpha ?? 0.05) / Math.max(1, m)
  const looks = inp.looks ?? 1
  if (inp.looks !== undefined && (!Number.isInteger(inp.looks) || inp.looks < 1)) {
    throw new Error(`decide: looks must be a positive integer (got ${inp.looks})`)
  }
  // alpha (above) = base/m is the PRECISION/TIE level (sampling resolution, unchanged semantics).
  // alphaSig spends it further across looks: union over <= looks significance tests stays <= alpha.
  const alphaSig = alpha / Math.max(1, looks)
  const topRows = inp.rows.filter((r) => r.variant === top)
  const runnerRows = inp.rows.filter((r) => r.variant === runnerUp)
  const diffs = pairedDiffs(topRows, runnerRows)
  let ci: CI
  let sigLo = NaN
  if (diffs.length === 0) {
    ci = { lo: NaN, hi: NaN, halfWidth: NaN, meanDiff: NaN, nPairs: 0 }
  } else {
    const means = bootstrapMeans(diffs, { B: inp.bootstrap?.B, seed: inp.bootstrap?.seed })
    ci = ciFromMeans(means, seqMean(diffs), diffs.length, alpha)
    sigLo = ciFromMeans(means, seqMean(diffs), diffs.length, alphaSig).lo
  }
  // Evidence floor: zero overlap or too few matched pairs can't mint a verdict — keep
  // sampling, or report underpowered when the budget/n_max boundary is hit.
  if (ci.nPairs < minPairs) {
    return { outcome: inp.budgetExhausted || inp.nMaxReached ? 'underpowered' : 'continue', ci, top, runnerUp }
  }
  if (ci.lo >= -eps && ci.hi <= eps) return { outcome: 'tie', ci, top, runnerUp }
  // WINNER needs BOTH: significance at the look-corrected level (sigLo > 0) AND precision
  // (halfWidth of the alpha/m interval <= eps). Reported ci is the PRECISION interval.
  if (sigLo > 0 && ci.halfWidth <= eps) return { outcome: 'winner', ci, top, runnerUp }
  if (inp.budgetExhausted || inp.nMaxReached) return { outcome: 'underpowered', ci, top, runnerUp }
  return { outcome: 'continue', ci, top, runnerUp }
}

// Token-correct budget gate for the adaptive loop. The original guard compared budget.remaining()
// (TOKENS) to a tuple COUNT, so it only tripped near zero budget — the loop never gated on budget,
// only on n_max. Estimate the next round's token cost from the measured per-tuple spend so far and
// stop if there isn't room for it. Degrades safely: no budget directive (total null) or no cost data
// yet → false (let n_max bound the loop). Pure/import-free so it inlines into the sweep sandbox.
export interface BudgetGate {
  total: number | null      // budget.total (null when no "+Nk" directive set)
  remaining: number         // budget.remaining() in tokens
  spentThisRun: number      // tokens this sweep has consumed so far (budget.spent() − baseline)
  tuplesAttempted: number   // tuples run so far this sweep (rounds × tuplesPerRound)
  tuplesPerRound: number    // variants × cases × seedBatch
}
export function nextRoundOverBudget(g: BudgetGate): boolean {
  if (g.total == null) return false
  if (g.tuplesAttempted <= 0 || g.spentThisRun <= 0) return false
  const perTuple = g.spentThisRun / g.tuplesAttempted
  return g.remaining < perTuple * g.tuplesPerRound
}
