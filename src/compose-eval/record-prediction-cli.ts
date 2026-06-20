import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { appendPrediction } from './record-prediction'

// Usage: npx tsx src/compose-eval/record-prediction-cli.ts <composition> <run_id> <predicted> <measured>
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const [comp, runId, predS, measS] = process.argv.slice(2)
const predicted = Number(predS), measured = Number(measS)
if (!comp || !runId || !Number.isFinite(predicted) || !Number.isFinite(measured)) {
  process.stderr.write('usage: record-prediction-cli.ts <composition> <run_id> <predicted> <measured>\n')
  process.exit(2)
}
const { row, bias } = appendPrediction(join(ROOT, 'ledger', 'predictions.jsonl'), { composition: comp, run_id: runId, predicted, measured })
console.log(
  `recorded residual ${row.residual.toFixed(3)} -> ledger/predictions.jsonl `
  + `(n=${bias.n}, meanResidual=${bias.meanResidual.toFixed(3)}${bias.biased ? ', BIASED — revisit the prediction model' : ''})`,
)
