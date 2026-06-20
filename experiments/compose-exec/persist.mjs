// Append xm.js runs to ledger/xm-runs.jsonl with a run_id + corpus tag so xa.mjs can pool/pair.
// Usage: node compose-exec/persist.mjs <task-output-or-result.json> <run_id> <corpus_tag> [note]
import { readFileSync, appendFileSync, mkdirSync } from 'node:fs'
const [file, runId, corpus, note] = process.argv.slice(2)
if (!file || !runId || !corpus) { console.error('usage: persist.mjs <file> <run_id> <corpus_tag> [note]'); process.exit(1) }
const raw = JSON.parse(readFileSync(file, 'utf8'))
const res = raw.result || raw   // accept either the task wrapper or a bare result
mkdirSync('ledger', { recursive: true })
let n = 0
for (const r of res.runs) {
  appendFileSync('ledger/xm-runs.jsonl', JSON.stringify({ run_id: runId, corpus, note: note || '', config: res.config, ...r }) + '\n')
  n++
}
console.log(`appended ${n} rows (run_id=${runId} corpus=${corpus}) to ledger/xm-runs.jsonl`)
