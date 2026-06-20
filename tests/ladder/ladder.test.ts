import { test, expect } from 'vitest'
import { MODEL_TIERS, rungResult, buildModelProfile, type SweepRung, type RungWinner } from '../../src/ladder/ladder'
import { parseModelProfile } from '../../src/core/model-profile'

// Helper: build a leaderboard from [variant, mean, stdev] triples.
const lb = (rows: Array<[string, number, number]>) =>
  rows.map(([variant, mean, stdev]) => ({ variant, mean, stdev, runs: 30, expected: 30 }))

test('MODEL_TIERS is cheapest-first', () => {
  expect(MODEL_TIERS).toEqual(['haiku', 'sonnet', 'opus'])
})

test('rungResult: null winner (unstable) is insufficient, still records top for context', () => {
  const r: SweepRung = { model: 'haiku', leaderboard: lb([['v1', 0.95, 0.18]]), winner: null }
  const rr = rungResult(r, 0.9)
  expect(rr.sufficient).toBe(false)
  expect(rr.winner).toBeNull()
  expect(rr.top_mean).toBeCloseTo(0.95, 5)
})

// --- v2 WinnerRecord (adaptive sweep): mean lives in `score`, gated on outcome ---

test('rungResult: v2 winner (score) clearing the bar with outcome=winner is sufficient', () => {
  const win: RungWinner = { variant: 'v1', score: 0.98, stdev: 0.05, outcome: 'winner' }
  const rr = rungResult({ model: 'sonnet', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win }, 0.9)
  expect(rr.sufficient).toBe(true)
  expect(rr.winner).toBe('v1')
  expect(rr.winner_mean).toBeCloseTo(0.98, 5)
})

test('rungResult: v2 winner with outcome=tie still graduates', () => {
  const win: RungWinner = { variant: 'v1', score: 0.95, stdev: 0.05, outcome: 'tie' }
  expect(rungResult({ model: 'haiku', leaderboard: lb([['v1', 0.95, 0.05]]), winner: win }, 0.9).sufficient).toBe(true)
})

test('rungResult: v2 winner above the bar but outcome=underpowered is NOT sufficient', () => {
  const win: RungWinner = { variant: 'v1', score: 0.98, stdev: 0.05, outcome: 'underpowered' }
  const rr = rungResult({ model: 'haiku', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win }, 0.9)
  expect(rr.sufficient).toBe(false)
  expect(rr.winner_mean).toBeCloseTo(0.98, 5)  // mean still recorded for context
})

test('rungResult: v2 winner above the bar but outcome=inconclusive_saturated is NOT sufficient', () => {
  const win: RungWinner = { variant: 'v1', score: 0.99, stdev: 0.01, outcome: 'inconclusive_saturated' }
  expect(rungResult({ model: 'haiku', leaderboard: lb([['v1', 0.99, 0.01]]), winner: win }, 0.9).sufficient).toBe(false)
})

test('rungResult: score takes precedence over mean when both present', () => {
  const win: RungWinner = { variant: 'v1', score: 0.85, mean: 0.99, stdev: 0.05, outcome: 'winner' }
  const rr = rungResult({ model: 'haiku', leaderboard: lb([['v1', 0.85, 0.05]]), winner: win }, 0.9)
  expect(rr.winner_mean).toBeCloseTo(0.85, 5)
  expect(rr.sufficient).toBe(false)
})

test('rungResult: winner with neither score nor mean is not sufficient and fails profile validation', () => {
  const win: RungWinner = { variant: 'v1', stdev: 0.05 }
  const rr = rungResult({ model: 'haiku', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win }, 0.9)
  expect(rr.sufficient).toBe(false)
  expect(rr.winner_mean).toBeUndefined()
  const profile = buildModelProfile('x', 0.9, 0.15, [{ model: 'haiku', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win }])
  expect(() => parseModelProfile(profile)).toThrow(/winner_mean/)
})

// --- v1 LeaderRow fallback (no outcome field) ---

test('rungResult: v1 winner (mean, no outcome) with mean >= bar is sufficient', () => {
  const win: RungWinner = { variant: 'v1', mean: 0.98, stdev: 0.05 }
  const rr = rungResult({ model: 'sonnet', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win }, 0.9)
  expect(rr.sufficient).toBe(true)
  expect(rr.winner).toBe('v1')
  expect(rr.winner_mean).toBeCloseTo(0.98, 5)
})

test('rungResult: v1 winner below bar is insufficient', () => {
  const win: RungWinner = { variant: 'v1', mean: 0.8, stdev: 0.05 }
  expect(rungResult({ model: 'haiku', leaderboard: lb([['v1', 0.8, 0.05]]), winner: win }, 0.9).sufficient).toBe(false)
})

test('buildModelProfile: lives_at = first sufficient tier', () => {
  const win: RungWinner = { variant: 'v1', score: 0.98, stdev: 0.05, outcome: 'winner' }
  const rungs: SweepRung[] = [
    { model: 'haiku', leaderboard: lb([['v1', 0.95, 0.18]]), winner: null },
    { model: 'sonnet', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win },
  ]
  const p = buildModelProfile('classify-text', 0.9, 0.15, rungs)
  expect(p.lives_at).toBe('sonnet')
  expect(p.ladder).toHaveLength(2)
  expect(() => parseModelProfile(p)).not.toThrow()
})

test('buildModelProfile: lives_at null when no rung sufficient', () => {
  const win: RungWinner = { variant: 'v1', score: 0.8, stdev: 0.02, outcome: 'winner' }
  const rungs: SweepRung[] = [{ model: 'opus', leaderboard: lb([['v1', 0.8, 0.02]]), winner: win }]
  expect(buildModelProfile('x', 0.9, 0.15, rungs).lives_at).toBeNull()
})

test('buildModelProfile: an underpowered v2 record cannot set lives_at (the drift bug)', () => {
  // Before the fix: ladder read winner.mean (undefined on v2 records) -> sufficient false everywhere.
  // After: reads score, but gates on outcome - underpowered never graduates even above the bar.
  const win: RungWinner = { variant: 'v1', score: 0.98, stdev: 0.05, outcome: 'underpowered' }
  const p = buildModelProfile('x', 0.9, 0.15, [{ model: 'haiku', leaderboard: lb([['v1', 0.98, 0.05]]), winner: win }])
  expect(p.lives_at).toBeNull()
})
