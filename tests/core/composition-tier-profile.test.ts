import { test, expect } from 'vitest'
import { parseCompositionTierProfile } from '../../src/core/composition-tier-profile'

const valid = {
  composition: 'research-orchestration',
  assignment: { plan: 'haiku', search: 'haiku', synth: 'opus' },
  status: 'sufficient',
  e2e: { outcome: 'tie', ci: { lo: -0.03, hi: 0.02 }, allOpusMean: 0.81, heteroMean: 0.80 },
  escalations: [{ step: 'synth', from: 'sonnet', to: 'opus' }],
  n_final: 12, frozen_at: '2026-06-10',
}

test('parseCompositionTierProfile accepts a valid record', () => {
  const r = parseCompositionTierProfile(valid)
  expect(r.status).toBe('sufficient')
  expect(r.assignment.synth).toBe('opus')
})

test('accepts empty escalations and all three statuses', () => {
  for (const status of ['sufficient', 'all_opus', 'best_insufficient']) {
    expect(() => parseCompositionTierProfile({ ...valid, status, escalations: [] })).not.toThrow()
  }
})

test('rejects an unknown status', () => {
  expect(() => parseCompositionTierProfile({ ...valid, status: 'great' })).toThrow()
})

test('rejects a missing e2e block', () => {
  const { e2e, ...rest } = valid
  expect(() => parseCompositionTierProfile(rest)).toThrow()
})
