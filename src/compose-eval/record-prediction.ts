import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { residualRow, predictionBias, type ResidualInput, type ResidualRow, type BiasReport } from '../sweep/residual'

// Appends one composition-run residual to the predictions ledger and returns the running bias.
// This is the data that can FALSIFY the ∏-of-means prediction model — the machinery existed
// (residual.ts) but the ledger had never been populated (hardening-3).
export function appendPrediction(ledgerPath: string, inp: ResidualInput): { row: ResidualRow; bias: BiasReport } {
  const row = residualRow(inp)
  mkdirSync(dirname(ledgerPath), { recursive: true })
  appendFileSync(ledgerPath, JSON.stringify(row) + '\n')
  const rows: ResidualRow[] = readFileSync(ledgerPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  return { row, bias: predictionBias(rows) }
}
