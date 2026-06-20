import { readFileSync } from 'node:fs'
import { reconcileRows } from './reconcile'

// Usage: node dist/sweep/reconcile-cli.js <rows.json>
// rows.json = the `rows` array a sweep workflow returned, dumped verbatim by the driving session.
const rowsPath = process.argv[2]
if (!rowsPath) { process.stderr.write('usage: reconcile-cli.js <rows.json>\n'); process.exit(2) }
const rows = JSON.parse(readFileSync(rowsPath, 'utf8'))
if (!Array.isArray(rows) || rows.length === 0) {
  process.stderr.write('reconcile: rows.json must be a non-empty array\n'); process.exit(2)
}
const r = reconcileRows(rows)
if (r.failures.length) {
  process.stderr.write(`reconcile: ${r.failures.length}/${r.checked} rows failed provenance:\n  - ${r.failures.join('\n  - ')}\n`)
  process.exit(1)
}
console.log(`reconcile: ${r.checked} rows verified against disk`)
