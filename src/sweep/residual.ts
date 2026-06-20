// Tracks how well the analytic composition prediction matches reality. Append one row per composition
// run to ledger/predictions.jsonl; predictionBias flags a model that is systematically off so we know
// to revisit it — measure before re-deriving (e.g. whether fanin needs a min-input term).
export interface ResidualInput { composition: string; run_id: string; predicted: number; measured: number }
export interface ResidualRow extends ResidualInput { residual: number }
export interface BiasReport { meanResidual: number; n: number; biased: boolean }

export function residualRow(inp: ResidualInput): ResidualRow {
  return { ...inp, residual: inp.measured - inp.predicted }
}

export function predictionBias(rows: ResidualRow[], tolerance = 0.1): BiasReport {
  const n = rows.length
  const meanResidual = n ? rows.reduce((a, r) => a + r.residual, 0) / n : 0
  return { meanResidual, n, biased: Math.abs(meanResidual) > tolerance }
}
