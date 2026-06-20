import { test, expect } from 'vitest'
import { verdictRecord } from '../../src/sweep/verdict'

const base = {
  variant: 'v2-cot', run_id: 'r1', score: 0.6, stdev: 0.1, frozen_at: '2026-06-08',
  reference_model: 'claude-opus-4-8', discrimination: 0.4, n_final: 40,
  ci: { lo: 0.1, hi: 0.3, halfWidth: 0.1 },
  judge_model: 'claude-sonnet-4-6',
}

test('winner with score <= 0.85 -> calibrated, verdict_schema 2', () => {
  const r = verdictRecord({ ...base, outcome: 'winner' })
  expect(r.grade).toBe('calibrated')
  expect(r.verdict_schema).toBe(2)
  expect(r.outcome).toBe('winner')
})

test('winner with score > 0.85 -> discriminating', () => {
  const r = verdictRecord({ ...base, outcome: 'winner', score: 0.95 })
  expect(r.grade).toBe('discriminating')
})

test('tie -> discriminating', () => {
  expect(verdictRecord({ ...base, outcome: 'tie' }).grade).toBe('discriminating')
})

test('inconclusive_saturated -> saturated (eval cannot measure; NOT a claim the skill is useless)', () => {
  expect(verdictRecord({ ...base, outcome: 'inconclusive_saturated' }).grade).toBe('saturated')
})

test('underpowered -> underpowered (budget ran out; NOT a claim the skill is useless)', () => {
  expect(verdictRecord({ ...base, outcome: 'underpowered' }).grade).toBe('underpowered')
})

test('verdict record carries the judge model', () => {
  expect(verdictRecord({ ...base, outcome: 'winner' }).judge_model).toBe('claude-sonnet-4-6')
})

test('output validates against parseWinnerRecord', async () => {
  const { parseWinnerRecord } = await import('../../src/core/grade')
  expect(() => parseWinnerRecord(verdictRecord({ ...base, outcome: 'winner' }))).not.toThrow()
})
