import { test, expect } from 'vitest'
import { seededRng, pairedBootstrap, decide, nextRoundOverBudget, fnv1a, type Row } from '../../src/sweep/sequential'

test('seededRng is deterministic and in [0,1)', () => {
  const r1 = seededRng(42), r2 = seededRng(42)
  const a = [r1(), r1(), r1()], b = [r2(), r2(), r2()]
  expect(a).toEqual(b)
  for (const x of a) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1) }
})

const rows = (variant: string, scores: number[]): Row[] =>
  scores.map((s, i) => ({ variant, case: `c${i % 3}`, seed: Math.floor(i / 3), score: s }))

test('pairedBootstrap: clear separation -> CI excludes 0', () => {
  const w = rows('w', Array(30).fill(1))
  const r = rows('r', Array(30).fill(0))
  const ci = pairedBootstrap(w, r, { B: 500, seed: 1 })
  expect(ci.meanDiff).toBeCloseTo(1, 5)
  expect(ci.lo).toBeGreaterThan(0)
})

test('pairedBootstrap: identical variants -> meanDiff ~0, CI brackets 0', () => {
  const w = rows('w', Array(30).fill(0.5))
  const r = rows('r', Array(30).fill(0.5))
  const ci = pairedBootstrap(w, r, { B: 500, seed: 1 })
  expect(ci.meanDiff).toBeCloseTo(0, 5)
  expect(ci.lo).toBeLessThanOrEqual(0)
  expect(ci.hi).toBeGreaterThanOrEqual(0)
})

test('decide: WINNER when top beats runner decisively', () => {
  const all = [...rows('w', Array(30).fill(1)), ...rows('r', Array(30).fill(0))]
  const d = decide({ rows: all, variantIds: ['w', 'r'], budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 500, seed: 1 } })
  expect(d.outcome).toBe('winner')
  expect(d.top).toBe('w')
})

test('decide: TIE when difference is confidently within epsilon', () => {
  const all = [...rows('w', Array(30).fill(0.5)), ...rows('r', Array(30).fill(0.5))]
  const d = decide({ rows: all, variantIds: ['w', 'r'], epsilon: 0.05, budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 500, seed: 1 } })
  expect(d.outcome).toBe('tie')
})

test('decide: saturated short-circuits to inconclusive', () => {
  const all = [...rows('w', Array(9).fill(1)), ...rows('r', Array(9).fill(1))]
  const d = decide({ rows: all, variantIds: ['w', 'r'], budgetExhausted: false, nMaxReached: false, saturated: true, bootstrap: { B: 200, seed: 1 } })
  expect(d.outcome).toBe('inconclusive_saturated')
})

test('decide: underpowered when budget gone and still indecisive', () => {
  // tiny noisy sample, not within epsilon, not excluding 0
  const all = [
    { variant: 'w', case: 'c0', seed: 0, score: 1 }, { variant: 'w', case: 'c1', seed: 0, score: 0 },
    { variant: 'r', case: 'c0', seed: 0, score: 0 }, { variant: 'r', case: 'c1', seed: 0, score: 1 },
  ]
  const d = decide({ rows: all, variantIds: ['w', 'r'], epsilon: 0.01, budgetExhausted: true, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } })
  expect(d.outcome).toBe('underpowered')
})

test('decide: continue when indecisive but budget remains', () => {
  const all = [
    { variant: 'w', case: 'c0', seed: 0, score: 1 }, { variant: 'w', case: 'c1', seed: 0, score: 0 },
    { variant: 'r', case: 'c0', seed: 0, score: 0 }, { variant: 'r', case: 'c1', seed: 0, score: 1 },
  ]
  const d = decide({ rows: all, variantIds: ['w', 'r'], epsilon: 0.01, budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } })
  expect(d.outcome).toBe('continue')
})

// --- T1: degenerate bootstrap / minimum-n floor ---

test('pairedBootstrap: zero overlapping pairs -> degenerate marker (nPairs 0, non-finite bounds)', () => {
  const w: Row[] = [{ variant: 'w', case: 'c0', seed: 0, score: 1 }]
  const r: Row[] = [{ variant: 'r', case: 'c0', seed: 9, score: 0 }]   // no (case,seed) overlap
  const ci = pairedBootstrap(w, r, { B: 200, seed: 1 })
  expect(ci.nPairs).toBe(0)
  expect(Number.isFinite(ci.lo)).toBe(false)
  expect(Number.isFinite(ci.hi)).toBe(false)
})

test('pairedBootstrap: surfaces nPairs (matched pair count)', () => {
  const w = rows('w', Array(30).fill(1))
  const r = rows('r', Array(30).fill(0))
  expect(pairedBootstrap(w, r, { B: 200, seed: 1 }).nPairs).toBe(30)
})

test('pairedBootstrap: B=0 throws; B=1 yields a finite CI', () => {
  const w = rows('w', Array(6).fill(1))
  const r = rows('r', Array(6).fill(0))
  expect(() => pairedBootstrap(w, r, { B: 0, seed: 1 })).toThrow(/B/)
  const ci = pairedBootstrap(w, r, { B: 1, seed: 1 })
  expect(Number.isFinite(ci.lo)).toBe(true)
  expect(Number.isFinite(ci.hi)).toBe(true)
})

test('decide: zero-overlap pairs cannot mint tie or winner', () => {
  const all: Row[] = [
    { variant: 'w', case: 'c0', seed: 0, score: 0.5 }, { variant: 'w', case: 'c1', seed: 0, score: 0.5 },
    { variant: 'r', case: 'c0', seed: 9, score: 0.5 }, { variant: 'r', case: 'c1', seed: 9, score: 0.5 },
  ]
  const open = decide({ rows: all, variantIds: ['w', 'r'], budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } })
  expect(open.outcome).toBe('continue')
  const done = decide({ rows: all, variantIds: ['w', 'r'], budgetExhausted: true, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } })
  expect(done.outcome).toBe('underpowered')
})

test('decide: a variant with zero rows cannot be top or runnerUp', () => {
  const all = rows('w', Array(30).fill(0.5))
  const d = decide({ rows: all, variantIds: ['w', 'ghost'], budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } })
  expect(d.top).toBe('w')
  expect(d.runnerUp).toBeNull()
  expect(d.outcome).toBe('continue')   // one measured variant -> no comparison, keep sampling
})

test('decide: single pair (all-identical diffs, zero-width CI) -> continue, not tie/winner', () => {
  const all: Row[] = [
    { variant: 'w', case: 'c0', seed: 0, score: 1 },
    { variant: 'r', case: 'c0', seed: 0, score: 0 },
  ]
  const d = decide({ rows: all, variantIds: ['w', 'r'], budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } })
  expect(d.outcome).toBe('continue')
  expect(d.ci?.nPairs).toBe(1)
})

test('decide: minPairs boundary — below floor continues, at floor decides', () => {
  const mk = (n: number): Row[] => Array.from({ length: n }, (_, i) => ([
    { variant: 'w', case: `c${i}`, seed: 0, score: 0.5 },
    { variant: 'r', case: `c${i}`, seed: 0, score: 0.5 },
  ])).flat()
  const base = { variantIds: ['w', 'r'], budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 200, seed: 1 } }
  expect(decide({ ...base, rows: mk(4) }).outcome).toBe('continue')    // 4 < default minPairs 5
  expect(decide({ ...base, rows: mk(5) }).outcome).toBe('tie')         // 5 pairs, identical -> tie
  expect(decide({ ...base, rows: mk(4), minPairs: 4 }).outcome).toBe('tie')   // explicit floor
})

// --- T4: precision-gated WINNER ---

test('decide: ci.lo > 0 alone is not enough — winner requires halfWidth <= eps', () => {
  // all diffs positive (lo > 0 certain) but spread keeps the CI wide
  const all: Row[] = []
  for (let i = 0; i < 30; i++) {
    all.push({ variant: 'w', case: `c${i}`, seed: 0, score: 1 })
    all.push({ variant: 'r', case: `c${i}`, seed: 0, score: i < 15 ? 0 : 0.9 })
  }
  const d = decide({ rows: all, variantIds: ['w', 'r'], epsilon: 0.05, budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 500, seed: 1 } })
  expect(d.ci!.lo).toBeGreaterThan(0)
  expect(d.ci!.halfWidth).toBeGreaterThan(0.05)
  expect(d.outcome).toBe('continue')
})

test('decide: replay determinism — same rows + seed -> deep-equal decision', () => {
  const all = [...rows('w', Array(30).fill(1)), ...rows('r', Array(30).fill(0))]
  const inp = { rows: all, variantIds: ['w', 'r'], budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 500, seed: 7 } }
  expect(decide(inp)).toEqual(decide(inp))
})

test('nextRoundOverBudget: no budget directive (total null) -> false', () => {
  expect(nextRoundOverBudget({ total: null, remaining: Infinity, spentThisRun: 0, tuplesAttempted: 0, tuplesPerRound: 36 })).toBe(false)
})

test('nextRoundOverBudget: no cost data yet (round 0) -> false', () => {
  expect(nextRoundOverBudget({ total: 300000, remaining: 300000, spentThisRun: 0, tuplesAttempted: 0, tuplesPerRound: 36 })).toBe(false)
})

test('nextRoundOverBudget: room for another round -> false', () => {
  // ~2778 tok/tuple over 36 tuples; next round ≈100k; remaining 200k > 100k
  expect(nextRoundOverBudget({ total: 300000, remaining: 200000, spentThisRun: 100000, tuplesAttempted: 36, tuplesPerRound: 36 })).toBe(false)
})

test('nextRoundOverBudget: not enough for another round -> true', () => {
  // ~6944 tok/tuple over 36 tuples; next round ≈250k; remaining 50k < 250k
  expect(nextRoundOverBudget({ total: 300000, remaining: 50000, spentThisRun: 250000, tuplesAttempted: 36, tuplesPerRound: 36 })).toBe(true)
})

test('comparisons option widens the CI beyond the variantIds-derived default', () => {
  // Two variants -> default divisor 1. With comparisons: 3 the same data must produce a
  // wider (more conservative) interval because alpha is split three ways.
  const rows: Row[] = []
  const rng = seededRng(7)
  for (let c = 0; c < 3; c++) for (let k = 0; k < 10; k++) {
    rows.push({ variant: 'A', case: `c${c}`, seed: k, score: rng() })
    rows.push({ variant: 'B', case: `c${c}`, seed: k, score: rng() })
  }
  const base = { rows, variantIds: ['A', 'B'], epsilon: 0.05, budgetExhausted: false, nMaxReached: false, saturated: false, bootstrap: { B: 500, seed: 1, alpha: 0.05 } }
  const d1 = decide(base)
  const d3 = decide({ ...base, comparisons: 3 })
  expect(d1.ci).not.toBeNull()
  expect(d3.ci).not.toBeNull()
  expect(d3.ci!.halfWidth).toBeGreaterThan(d1.ci!.halfWidth)
})

test('decide: comparisons: 0 throws with "positive integer" message', () => {
  const baseRows: Row[] = []
  for (let i = 0; i < 6; i++) {
    baseRows.push({ variant: 'A', case: `c${i}`, seed: 0, score: 1 })
    baseRows.push({ variant: 'B', case: `c${i}`, seed: 0, score: 0 })
  }
  const base = { rows: baseRows, variantIds: ['A', 'B'], budgetExhausted: false, nMaxReached: false, saturated: false }
  expect(() => decide({ ...base, comparisons: 0 })).toThrow(/positive integer/)
})

test('looks option: significance spends alpha across looks (winner harder under multi-look)', () => {
  // A modest true gap that wins under a single look should be able to fail significance
  // under many looks while the precision interval is unchanged.
  const rows: Row[] = []
  const rng = seededRng(11)
  for (let c = 0; c < 3; c++) for (let k = 0; k < 12; k++) {
    const x = (rng() + rng() + rng()) / 3
    rows.push({ variant: 'A', case: `c${c}`, seed: k, score: x })
    rows.push({ variant: 'B', case: `c${c}`, seed: k, score: Math.min(1, x + 0.06) })
  }
  const base = { rows, variantIds: ['A', 'B'], epsilon: 0.05, budgetExhausted: false, nMaxReached: true, saturated: false, bootstrap: { B: 400, seed: 3, alpha: 0.05 } }
  const single = decide({ ...base, looks: 1 })
  const many = decide({ ...base, looks: 50 })
  expect(many.ci!.halfWidth).toBeCloseTo(single.ci!.halfWidth, 10)  // precision interval unchanged
  // With alpha/50 the lower significance bound sits at the resample minimum; if the single-look
  // call already wins, the many-look call must not be MORE permissive.
  if (single.outcome !== 'winner') expect(many.outcome).not.toBe('winner')
})

test('looks: 0 throws', () => {
  const rows: Row[] = [
    { variant: 'A', case: 'c', seed: 0, score: 0.1 }, { variant: 'B', case: 'c', seed: 0, score: 0.9 },
    { variant: 'A', case: 'c', seed: 1, score: 0.1 }, { variant: 'B', case: 'c', seed: 1, score: 0.9 },
    { variant: 'A', case: 'c', seed: 2, score: 0.1 }, { variant: 'B', case: 'c', seed: 2, score: 0.9 },
    { variant: 'A', case: 'c', seed: 3, score: 0.1 }, { variant: 'B', case: 'c', seed: 3, score: 0.9 },
    { variant: 'A', case: 'c', seed: 4, score: 0.1 }, { variant: 'B', case: 'c', seed: 4, score: 0.9 },
  ]
  expect(() => decide({ rows, variantIds: ['A', 'B'], epsilon: 0.05, budgetExhausted: false, nMaxReached: false, saturated: false, looks: 0 })).toThrow(/positive integer/)
})

test('fnv1a: deterministic, salt-sensitive, hex-shaped', () => {
  expect(fnv1a('a|v2-cot|case|3')).toBe(fnv1a('a|v2-cot|case|3'))
  expect(fnv1a('a|v2-cot|case|3')).not.toBe(fnv1a('b|v2-cot|case|3'))
  expect(fnv1a('x')).toMatch(/^[0-9a-f]{8}$/)
})
