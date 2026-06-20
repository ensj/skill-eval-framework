import { test, expect } from 'vitest'
import { parseModelProfile } from '../../src/core/model-profile'

const valid = {
  skill_id: 'classify-text', success_bar: 0.9, variance_ceiling: 0.15,
  ladder: [
    { model: 'haiku', winner: null, top_mean: 0.95, top_stdev: 0.18, sufficient: false },
    { model: 'sonnet', winner: 'v1-baseline', winner_mean: 0.98, stdev: 0.05, top_mean: 0.98, top_stdev: 0.05, sufficient: true },
  ],
  lives_at: 'sonnet',
}

test('parseModelProfile accepts a valid profile', () => {
  expect(parseModelProfile(valid).lives_at).toBe('sonnet')
})

test('parseModelProfile accepts lives_at = null', () => {
  expect(parseModelProfile({ ...valid, lives_at: null }).lives_at).toBeNull()
})

test('parseModelProfile rejects a rung missing required fields', () => {
  const bad = { ...valid, ladder: [{ model: 'haiku' }] }
  expect(() => parseModelProfile(bad)).toThrow()
})
