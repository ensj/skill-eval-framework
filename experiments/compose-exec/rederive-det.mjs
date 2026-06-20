// Re-derive deterministic metrics over the ledger with the negation-guarded detMetrics (loop 12), to
// confirm the loop-11 det anomalies were needle artifacts — not execution-model effects. No agent runs.
import { readFileSync } from 'node:fs'
import { detMetrics } from './det2.mjs'
const rows = readFileSync('ledger/xm-runs.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
const gtCache = {}
const gtFor = (corpus) => {
  if (!(corpus in gtCache)) {
    try { gtCache[corpus] = JSON.parse(readFileSync(`compare/corpus-${corpus}.json`, 'utf8')).groundTruth }
    catch { gtCache[corpus] = null }
  }
  return gtCache[corpus]
}
console.log('# re-derived det (negation-guarded) — both arms should pass the hard ground-truth\n')
console.log('regime'.padEnd(46), 'arm'.padEnd(9), 'cov   fr    fh')
let anyFh = false
for (const r of rows) {
  if (!r.quality) continue
  const gt = gtFor(r.corpus)
  const d = detMetrics(r.affirmed, r.rejected, gt)
  if (!d) continue
  if (d.falsehood) anyFh = true
  console.log((r.note || r.corpus).slice(0, 45).padEnd(46), r.arm.padEnd(9),
    `${d.coverage ?? '-'}  ${d.false_refutation ?? '-'}  ${d.falsehood ?? '-'}`)
}
console.log(`\nfalsehood present anywhere after negation guard: ${anyFh ? 'YES (investigate)' : 'NO — clean'}`)
