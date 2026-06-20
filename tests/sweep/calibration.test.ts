import { test, expect } from 'vitest'
import { decide, seededRng, type Row } from '../../src/sweep/sequential'

// Replays the emitted adaptive loop's decision sequence on synthetic data: two variants whose
// per-(case,seed) scores come from the SAME distribution (null) or differ by `effect`. This is the
// empirical alpha/power calibration the precision-width rule's comments promise but never had.
function simulateSweep(opts: { seed: number; effect: number; cases?: number; seedBatch?: number; nMax?: number }) {
  const rng = seededRng(opts.seed)
  const cases = opts.cases ?? 3
  const seedBatch = opts.seedBatch ?? 5
  const nMax = opts.nMax ?? 30
  const noise = () => (rng() + rng() + rng()) / 3 // bell-ish on [0,1], sigma ~= 0.17
  const rows: Row[] = []
  let k0 = 0
  while (true) {
    for (let c = 0; c < cases; c++) {
      for (let k = k0; k < k0 + seedBatch; k++) {
        rows.push({ variant: 'A', case: `c${c}`, seed: k, score: noise() })
        rows.push({ variant: 'B', case: `c${c}`, seed: k, score: Math.min(1, noise() + opts.effect) })
      }
    }
    k0 += seedBatch
    const d = decide({
      rows, variantIds: ['A', 'B'], epsilon: 0.05,
      budgetExhausted: false, nMaxReached: k0 >= nMax, saturated: false,
      bootstrap: { B: 200, seed: opts.seed * 7919 + 1, alpha: 0.05 },
      looks: Math.ceil(nMax / seedBatch),
    })
    if (d.outcome !== 'continue') return d
  }
}

test('null calibration: false-winner rate with zero true effect stays at/below nominal alpha', () => {
  const SIMS = 150
  let falseWinners = 0
  for (let s = 1; s <= SIMS; s++) {
    if (simulateSweep({ seed: s, effect: 0 }).outcome === 'winner') falseWinners++
  }
  // Nominal alpha 0.05. If this fails, the stopping rule is mis-calibrated — that is a REAL
  // finding to surface, not a bound to loosen.
  expect(falseWinners / SIMS).toBeLessThanOrEqual(0.05)
})

test('power sanity: a +0.2 true effect is found as winner most of the time', () => {
  const SIMS = 50
  let winners = 0
  for (let s = 1; s <= SIMS; s++) {
    const d = simulateSweep({ seed: 100000 + s, effect: 0.2, cases: 4, nMax: 40 })
    if (d.outcome === 'winner' && d.top === 'B') winners++
  }
  expect(winners / SIMS).toBeGreaterThanOrEqual(0.7)
})
