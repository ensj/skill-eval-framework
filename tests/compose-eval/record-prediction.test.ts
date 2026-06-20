import { test, expect } from 'vitest'
import { appendPrediction } from '../../src/compose-eval/record-prediction'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('appendPrediction writes one residual row per call and reports running bias', () => {
  const ledger = join(mkdtempSync(join(tmpdir(), 'pred-')), 'predictions.jsonl')
  const r1 = appendPrediction(ledger, { composition: 'research', run_id: 'r1', predicted: 0.8, measured: 0.7 })
  const r2 = appendPrediction(ledger, { composition: 'research', run_id: 'r2', predicted: 0.8, measured: 0.65 })
  const lines = readFileSync(ledger, 'utf8').trim().split('\n')
  expect(lines).toHaveLength(2)
  expect(JSON.parse(lines[0]!).residual).toBeCloseTo(-0.1)
  expect(r2.bias.n).toBe(2)
  expect(r2.bias.meanResidual).toBeCloseTo(-0.125)
  expect(r2.bias.biased).toBe(true)   // |mean residual| > 0.1 tolerance
  expect(r1.bias.n).toBe(1)
})
