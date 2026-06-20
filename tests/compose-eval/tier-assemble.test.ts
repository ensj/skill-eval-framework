import { test, expect } from 'vitest'
import { floorAssignment, escalate, allAtTop, type TierProfileLite } from '../../src/compose-eval/tier-assemble'

const TIERS = ['haiku', 'sonnet', 'opus']
const certified = (tier: string, lo = -0.02, hi = 0.03): TierProfileLite => ({
  status: 'certified', certified_tier: tier,
  perTier: [{ tier, ci_vs_top: { lo, hi } }],
})

test('floorAssignment: certified steps take their tier; top_only/missing -> opus', () => {
  const a = floorAssignment(['plan', 'search', 'synth'], {
    plan: certified('haiku'), search: certified('sonnet'),
    synth: { status: 'top_only', certified_tier: null, perTier: [] },
  }, TIERS)
  expect(a).toEqual({ plan: 'haiku', search: 'sonnet', synth: 'opus' })
})

test('floorAssignment: a missing profile -> opus', () => {
  expect(floorAssignment(['x'], {}, TIERS)).toEqual({ x: 'opus' })
})

test('allAtTop: true only when every step is the top tier', () => {
  expect(allAtTop({ a: 'opus', b: 'opus' }, TIERS)).toBe(true)
  expect(allAtTop({ a: 'opus', b: 'sonnet' }, TIERS)).toBe(false)
})

test('escalate: bumps the largest-gap step one tier', () => {
  // plan haiku (gap 2), search sonnet (gap 1) -> bump plan to sonnet
  const e = escalate({ plan: 'haiku', search: 'sonnet' }, { plan: certified('haiku'), search: certified('sonnet') }, TIERS)
  expect(e).not.toBeNull()
  expect(e!.step).toBe('plan'); expect(e!.from).toBe('haiku'); expect(e!.to).toBe('sonnet')
  expect(e!.assignment).toEqual({ plan: 'sonnet', search: 'sonnet' })
})

test('escalate: equal gaps -> tie-break by higher fragility (CI closer to a real gap)', () => {
  // both haiku (gap 2); b has the more fragile tie (|hi| larger) -> bump b
  const e = escalate({ a: 'haiku', b: 'haiku' },
    { a: certified('haiku', -0.01, 0.01), b: certified('haiku', -0.01, 0.04) }, TIERS)
  expect(e!.step).toBe('b')
})

test('escalate: all at top -> null (terminal)', () => {
  expect(escalate({ a: 'opus', b: 'opus' }, {}, TIERS)).toBeNull()
})
