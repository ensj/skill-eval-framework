import { test, expect } from 'vitest'
import { mean, stdev, buildLeaderboard, selectWinner, predictedMean, deltaPredicted, discrimination, caseHasSpread, grade } from '../../src/sweep/aggregate'

test('mean / stdev', () => {
  expect(mean([1, 1, 1])).toBe(1)
  expect(mean([])).toBe(0)
  expect(stdev([1])).toBe(0)            // <2 samples
  expect(stdev([0, 1])).toBeCloseTo(0.7071, 3)
})

test('buildLeaderboard carries runs/expected, sorted by mean desc', () => {
  const rows = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'a', case: 'c1', seed: 1, score: 1 },
    { variant: 'b', case: 'c1', seed: 0, score: 0.5 },
  ]
  const lb = buildLeaderboard(rows, ['a', 'b'], 2)
  expect(lb[0]).toMatchObject({ variant: 'a', mean: 1, runs: 2, expected: 2 })
  expect(lb[1]).toMatchObject({ variant: 'b', runs: 1, expected: 2 })
})

test('selectWinner excludes under-covered variants (runs != expected)', () => {
  const lb = [{ variant: 'b', mean: 1, stdev: 0, runs: 1, expected: 2 },
              { variant: 'a', mean: 0.9, stdev: 0, runs: 2, expected: 2 }]
  expect(selectWinner(lb, 0.15)?.variant).toBe('a')   // b is under-covered, can't win
})

test('selectWinner returns null when none within variance ceiling', () => {
  const lb = [{ variant: 'a', mean: 1, stdev: 0.9, runs: 2, expected: 2 }]
  expect(selectWinner(lb, 0.15)).toBeNull()
})

test('linear composition prediction = product of winner means; delta = measured - predicted', () => {
  expect(predictedMean([1, 0.9])).toBeCloseTo(0.9, 5)
  expect(deltaPredicted(0.85, [1, 0.9])).toBeCloseTo(-0.05, 5)
})

test('discrimination = best minus worst variant mean (leaderboard sorted desc)', () => {
  const lb = [
    { variant: 'a', mean: 0.9, stdev: 0, runs: 6, expected: 6 },
    { variant: 'b', mean: 0.5, stdev: 0, runs: 6, expected: 6 },
  ]
  expect(discrimination(lb)).toBeCloseTo(0.4, 5)
  expect(discrimination([])).toBe(0)
})

test('caseHasSpread true only when some case has per-case stdev >= 0.05', () => {
  const saturated = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 1 },
  ]
  expect(caseHasSpread(saturated)).toBe(false)
  const allZero = [
    { variant: 'a', case: 'c1', seed: 0, score: 0 }, { variant: 'b', case: 'c1', seed: 0, score: 0 },
  ]
  expect(caseHasSpread(allZero)).toBe(false)
  const mixed = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 0 },
  ]
  expect(caseHasSpread(mixed)).toBe(true)
})

test('caseHasSpread: a constant continuous score (e.g. 0.7) is NOT spread', () => {
  const constant = [
    { variant: 'a', case: 'c1', seed: 0, score: 0.7 }, { variant: 'b', case: 'c1', seed: 0, score: 0.7 },
    { variant: 'a', case: 'c1', seed: 1, score: 0.7 }, { variant: 'b', case: 'c1', seed: 1, score: 0.7 },
  ]
  expect(caseHasSpread(constant)).toBe(false)
})

test('caseHasSpread: continuous variation across variants counts as spread', () => {
  const varying = [
    { variant: 'a', case: 'c1', seed: 0, score: 0.9 }, { variant: 'b', case: 'c1', seed: 0, score: 0.5 },
  ]
  expect(caseHasSpread(varying)).toBe(true)
})

test('grade: all-perfect sweep is rejected (ceiling item)', () => {
  const rows = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 1 },
  ]
  const lb = [
    { variant: 'a', mean: 1, stdev: 0, runs: 1, expected: 1 },
    { variant: 'b', mean: 1, stdev: 0, runs: 1, expected: 1 },
  ]
  expect(grade(lb, rows).grade).toBe('rejected')
})

test('grade: spread but winner saturates -> discriminating (A/B ok, not calibrated)', () => {
  const rows = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 0 },
  ]
  const lb = [
    { variant: 'a', mean: 1, stdev: 0, runs: 1, expected: 1 },
    { variant: 'b', mean: 0.5, stdev: 0, runs: 1, expected: 1 },
  ]
  const g = grade(lb, rows)
  expect(g.grade).toBe('discriminating')
  expect(g.discrimination).toBeCloseTo(0.5, 5)
})

test('grade: spread and winner mean in (0,0.85] -> calibrated', () => {
  const rows = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'a', case: 'c2', seed: 0, score: 0 },
    { variant: 'b', case: 'c1', seed: 0, score: 0 }, { variant: 'b', case: 'c2', seed: 0, score: 0 },
  ]
  const lb = [
    { variant: 'a', mean: 0.5, stdev: 0, runs: 2, expected: 2 },
    { variant: 'b', mean: 0, stdev: 0, runs: 2, expected: 2 },
  ]
  expect(grade(lb, rows).grade).toBe('calibrated')
})

test('grade: rejection reasons are specific (D passed, spread failed)', () => {
  const rows = [
    { variant: 'a', case: 'c1', seed: 0, score: 1 }, { variant: 'b', case: 'c1', seed: 0, score: 1 },
  ]
  const lb = [
    { variant: 'a', mean: 1, stdev: 0, runs: 1, expected: 1 },
    { variant: 'b', mean: 0.5, stdev: 0, runs: 1, expected: 1 },
  ]
  const g = grade(lb, rows)               // D=0.5 (>=0.3) but every case is constant → no spread
  expect(g.grade).toBe('rejected')
  expect(g.reasons.some((r) => r.includes('< 0.3'))).toBe(false)   // must NOT blame D
  expect(g.reasons.some((r) => r.includes('stdev'))).toBe(true)
})
