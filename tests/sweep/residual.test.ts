import { test, expect } from 'vitest'
import { residualRow, predictionBias } from '../../src/sweep/residual'

test('residualRow computes residual = measured - predicted', () => {
  const r = residualRow({ composition: 'classify-then-schema', run_id: 'r1', predicted: 0.72, measured: 0.70 })
  expect(r.residual).toBeCloseTo(-0.02, 5)
})

test('predictionBias flags systematic bias beyond tolerance', () => {
  const rows = [
    { composition: 'x', run_id: 'a', predicted: 0.7, measured: 0.5, residual: -0.2 },
    { composition: 'x', run_id: 'b', predicted: 0.7, measured: 0.52, residual: -0.18 },
  ]
  const b = predictionBias(rows, 0.1)
  expect(b.meanResidual).toBeLessThan(0)
  expect(b.biased).toBe(true)
})

test('predictionBias: small residuals -> not biased', () => {
  const rows = [
    { composition: 'x', run_id: 'a', predicted: 0.7, measured: 0.71, residual: 0.01 },
    { composition: 'x', run_id: 'b', predicted: 0.7, measured: 0.69, residual: -0.01 },
  ]
  expect(predictionBias(rows, 0.1).biased).toBe(false)
})
