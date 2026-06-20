import { test, expect } from 'vitest'
import { perCaseInfo, saturationVerdict, type Row } from '../../src/sweep/saturation'

test('perCaseInfo classifies ceiling / floor / discriminating', () => {
  const rows: Row[] = [
    // c-ceiling: everyone passes
    { variant: 'a', case: 'c-ceiling', seed: 0, score: 1 }, { variant: 'b', case: 'c-ceiling', seed: 0, score: 1 },
    // c-floor: everyone fails
    { variant: 'a', case: 'c-floor', seed: 0, score: 0 }, { variant: 'b', case: 'c-floor', seed: 0, score: 0 },
    // c-disc: a passes, b fails
    { variant: 'a', case: 'c-disc', seed: 0, score: 1 }, { variant: 'b', case: 'c-disc', seed: 0, score: 0 },
  ]
  const info = perCaseInfo(rows)
  const byCase = Object.fromEntries(info.map((i) => [i.case, i]))
  expect(byCase['c-ceiling']!.class).toBe('ceiling')
  expect(byCase['c-floor']!.class).toBe('floor')
  expect(byCase['c-disc']!.class).toBe('discriminating')
  expect(byCase['c-disc']!.discrimination).toBeGreaterThan(0)
})

test('saturationVerdict: all ceiling/floor -> saturated, 0 informative', () => {
  const rows: Row[] = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 1 },
    { variant: 'a', case: 'c2', seed: 0, score: 0 }, { variant: 'b', case: 'c2', seed: 0, score: 0 },
  ]
  const v = saturationVerdict(perCaseInfo(rows))
  expect(v.saturated).toBe(true)
  expect(v.informativeCases).toBe(0)
  expect(v.reasons.length).toBeGreaterThan(0)
})

test('saturationVerdict: at least one discriminating case -> not saturated', () => {
  const rows: Row[] = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 0 },
  ]
  const v = saturationVerdict(perCaseInfo(rows))
  expect(v.saturated).toBe(false)
  expect(v.informativeCases).toBe(1)
})

// --- T3: continuous scoring — ceiling/floor must fire on (mean, stdev), not pure pass-rate ---

const contCase = (c: string, scores: number[]): Row[] =>
  scores.map((s, i) => ({ variant: i % 2 ? 'b' : 'a', case: c, seed: i >> 1, score: s }))

test('continuous ceiling: mean >= 0.95 with stdev < 0.05 -> ceiling', () => {
  const info = perCaseInfo(contCase('c1', [0.95, 0.96, 0.94, 0.96, 0.95, 0.96]))
  expect(info[0]!.class).toBe('ceiling')
})

test('continuous floor: mean <= 0.05 with stdev < 0.05 -> floor', () => {
  const info = perCaseInfo(contCase('c1', [0.04, 0.03, 0.05, 0.04]))
  expect(info[0]!.class).toBe('floor')
})

test('high mean but high spread is still discriminating (not ceiling)', () => {
  const info = perCaseInfo(contCase('c1', [1, 1, 1, 0.86, 1, 1]))   // mean ~.977, stdev > 0.05
  expect(info[0]!.class).toBe('discriminating')
})

test('continuous saturated eval: all cases near-ceiling -> inconclusive fires', () => {
  const rows = [...contCase('c1', [0.97, 0.96, 0.98, 0.97]), ...contCase('c2', [0.95, 0.96, 0.95, 0.97])]
  expect(saturationVerdict(perCaseInfo(rows)).saturated).toBe(true)
})

test('perCaseInfo reports per-case stdev', () => {
  const info = perCaseInfo(contCase('c1', [1, 0, 1, 0]))
  expect(info[0]!.stdev).toBeGreaterThan(0.05)
})

test('binary regression: all-1.0 still classes ceiling; 0/1 mix still discriminating', () => {
  const rows: Row[] = [
    { variant: 'a', case: 'c-up', seed: 0, score: 1 }, { variant: 'b', case: 'c-up', seed: 0, score: 1 },
    { variant: 'a', case: 'c-mix', seed: 0, score: 1 }, { variant: 'b', case: 'c-mix', seed: 0, score: 0 },
  ]
  const byCase = Object.fromEntries(perCaseInfo(rows).map((i) => [i.case, i]))
  expect(byCase['c-up']!.class).toBe('ceiling')
  expect(byCase['c-mix']!.class).toBe('discriminating')
})
