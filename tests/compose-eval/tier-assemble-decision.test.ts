import { test, expect } from 'vitest'
import { assembleDecision, type DecisionInput } from '../../src/compose-eval/tier-assemble'

const TIERS = ['haiku', 'sonnet', 'opus']
const rows = (scores: number[]) => scores.map((s, i) => ({ case: `c${i % 3}`, seed: Math.floor(i / 3), score: s }))
const base = (over: Partial<DecisionInput>): DecisionInput => ({
  allOpusRows: rows(Array(12).fill(1)), heteroRows: rows(Array(12).fill(1)),
  assignment: { a: 'haiku' }, profiles: { a: { status: 'certified', certified_tier: 'haiku', perTier: [{ tier: 'haiku', ci_vs_top: { lo: -0.02, hi: 0.02 } }] } },
  tiers: TIERS, epsilon: 0.05, force_final: false, bootstrap: { B: 300, seed: 1 }, ...over,
})

test('tie -> ship sufficient', () => {
  const d = assembleDecision(base({}))
  expect(d.action).toBe('ship'); expect(d.status).toBe('sufficient')
})

test('all-opus clearly better -> escalate the assignment', () => {
  const d = assembleDecision(base({ allOpusRows: rows(Array(12).fill(1)), heteroRows: rows(Array(12).fill(0)), force_final: true }))
  expect(d.action).toBe('escalate')
  expect(d.nextAssignment).toEqual({ a: 'sonnet' })
  expect(d.escalation).toMatchObject({ step: 'a', from: 'haiku', to: 'sonnet' })
})

test('heterogeneous clearly better -> ship (no loss)', () => {
  const d = assembleDecision(base({ allOpusRows: rows(Array(12).fill(0)), heteroRows: rows(Array(12).fill(1)), force_final: true }))
  expect(d.action).toBe('ship')
})

test('indecisive and not final -> need_seeds', () => {
  const d = assembleDecision(base({ allOpusRows: rows([1,0,1,0,1,0,1,0,1,0,1,0]), heteroRows: rows([0,1,0,1,0,1,0,1,0,1,0,1]), epsilon: 0.001, force_final: false }))
  expect(d.action).toBe('need_seeds')
})

test('escalate with an all-opus assignment -> ship all_opus', () => {
  const d = assembleDecision(base({ assignment: { a: 'opus' }, allOpusRows: rows(Array(12).fill(1)), heteroRows: rows(Array(12).fill(0)), force_final: true }))
  expect(d.action).toBe('ship'); expect(d.status).toBe('all_opus')
})

test('target above the all-opus mean -> best_insufficient', () => {
  const d = assembleDecision(base({ allOpusRows: rows(Array(12).fill(0.5)), heteroRows: rows(Array(12).fill(0.5)), target: 0.9 }))
  expect(d.action).toBe('stop'); expect(d.status).toBe('best_insufficient')
})
