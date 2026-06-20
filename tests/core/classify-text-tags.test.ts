import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseVariantStrategies } from '../../src/core/strategy-records'
import { STRATEGY_BY_ID } from '../../src/strategies/index'

test('classify-text variant tags parse and reference known strategies', () => {
  const tags = parseVariantStrategies(JSON.parse(readFileSync(new URL('../../src/skills/classify-text/variant-strategies.json', import.meta.url), 'utf8')))
  expect(tags['v2-cot']).toEqual(['chain-of-thought'])
  expect(tags['v3-fewshot']).toEqual(['few-shot'])
  for (const ids of Object.values(tags)) {
    for (const id of ids) expect(STRATEGY_BY_ID[id], `unknown strategy ${id}`).toBeDefined()
  }
})
