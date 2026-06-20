import { test, expect } from 'vitest'
import { parseTierProfile } from '../../src/core/tier-profile'

const valid = {
  skillId: 'distill-source', variant: 'v1-baseline', top_tier: 'opus',
  status: 'certified', certified_tier: 'haiku',
  perTier: [
    { tier: 'haiku', mean: 0.92, n: 24, ci_vs_top: { lo: -0.03, hi: 0.04 }, outcome: 'tie' },
    { tier: 'opus', mean: 0.93, n: 24, ci_vs_top: { lo: 0, hi: 0 }, outcome: 'tie' },
  ],
  n_final: 24, frozen_at: '2026-06-10',
}

test('parseTierProfile accepts a valid certified profile', () => {
  const r = parseTierProfile(valid)
  expect(r.status).toBe('certified')
  expect(r.certified_tier).toBe('haiku')
  expect(r.perTier).toHaveLength(2)
})

test('parseTierProfile allows certified_tier null (top_only / uncertified)', () => {
  expect(() => parseTierProfile({ ...valid, status: 'top_only', certified_tier: null })).not.toThrow()
})

test('parseTierProfile rejects an unknown status', () => {
  expect(() => parseTierProfile({ ...valid, status: 'great' })).toThrow()
})

test('parseTierProfile rejects a missing perTier field', () => {
  const { perTier, ...rest } = valid
  expect(() => parseTierProfile(rest)).toThrow()
})
