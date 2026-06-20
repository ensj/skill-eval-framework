import { test, expect } from 'vitest'
import { harvestEffects } from '../../src/strategy-harvest/harvest'
import { STRATEGIES } from '../../src/strategies/index'
import type { LedgerRow } from '../../src/core/strategy-records'

const row = (model: string, variant: string, mean: number): LedgerRow =>
  ({ run_id: 'r', skill: 'classify-text', model, variant, mean, stdev: 0, runs: 30, frozen_at: '2026-06-07' })

const tags = { 'classify-text': { 'v1-baseline': [], 'v2-cot': ['chain-of-thought'], 'v3-fewshot': ['few-shot'] } }

test('chain-of-thought is negative on haiku, zero on opus (the real finding)', () => {
  const rows: LedgerRow[] = [
    row('opus', 'v1-baseline', 1.0), row('opus', 'v2-cot', 1.0), row('opus', 'v3-fewshot', 1.0),
    row('haiku', 'v1-baseline', 0.95), row('haiku', 'v2-cot', 0.8167), row('haiku', 'v3-fewshot', 0.8167),
  ]
  const effects = harvestEffects(rows, tags, STRATEGIES)
  const cotHaiku = effects.find((e) => e.strategy === 'chain-of-thought' && e.model === 'haiku')!
  const cotOpus = effects.find((e) => e.strategy === 'chain-of-thought' && e.model === 'opus')!
  // haiku: mean(v2=0.8167) - mean(v1=0.95, v3=0.8167)=0.8833 = -0.0667
  expect(cotHaiku.effect).toBeCloseTo(-0.0667, 3)
  expect(cotHaiku.confidence).toBe('observational')
  expect(cotHaiku.n).toBe(1)
  expect(cotOpus.effect).toBeCloseTo(0, 5)
  expect(cotOpus.n).toBe(1)
})

test('a strategy with no contrast (used by all or none) yields no effect entry', () => {
  // no variant uses self-critique -> no contrast -> omitted
  const rows: LedgerRow[] = [row('haiku', 'v1-baseline', 0.9), row('haiku', 'v2-cot', 0.8)]
  const effects = harvestEffects(rows, tags, STRATEGIES)
  expect(effects.find((e) => e.strategy === 'self-critique')).toBeUndefined()
})

test('effect pools across skills that each show a contrast (n = skill count)', () => {
  // chain-of-thought on haiku across two skills:
  //   classify-text: using(v2-cot)=0.8 vs notUsing(v1-baseline)=1.0 -> -0.2
  //   extract:       using(v2-cot)=0.9 vs notUsing(v1-baseline)=1.0 -> -0.1
  //   pooled effect = mean(-0.2, -0.1) = -0.15, n=2
  const rows: LedgerRow[] = [
    { run_id: 'r', skill: 'classify-text', model: 'haiku', variant: 'v1-baseline', mean: 1.0, stdev: 0, runs: 30, frozen_at: '2026-06-07' },
    { run_id: 'r', skill: 'classify-text', model: 'haiku', variant: 'v2-cot', mean: 0.8, stdev: 0, runs: 30, frozen_at: '2026-06-07' },
    { run_id: 'r', skill: 'extract', model: 'haiku', variant: 'v1-baseline', mean: 1.0, stdev: 0, runs: 30, frozen_at: '2026-06-07' },
    { run_id: 'r', skill: 'extract', model: 'haiku', variant: 'v2-cot', mean: 0.9, stdev: 0, runs: 30, frozen_at: '2026-06-07' },
  ]
  const twoSkillTags = {
    'classify-text': { 'v1-baseline': [], 'v2-cot': ['chain-of-thought'] },
    'extract': { 'v1-baseline': [], 'v2-cot': ['chain-of-thought'] },
  }
  const effects = harvestEffects(rows, twoSkillTags, STRATEGIES)
  const cot = effects.find((e) => e.strategy === 'chain-of-thought' && e.model === 'haiku')!
  expect(cot.effect).toBeCloseTo(-0.15, 5)
  expect(cot.n).toBe(2)
  expect(cot.contexts.sort()).toEqual(['classify-text', 'extract'])
})
