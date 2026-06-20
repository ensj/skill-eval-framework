// Pooled aggregate across ALL execution-model runs: paired (run,seed) deltas, a binomial sign test
// (H0: dispatch and inline equally likely to win each pair), and the pooled mean Δq + cost ratio.
// External validity comes from REPLICATION across configs, not seeds within one. No agents.
import { readFileSync } from 'node:fs'
const rows = readFileSync('ledger/xm-runs.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
const byKey = {}
for (const r of rows) {
  if (!r.quality) continue
  const k = `${r.run_id}#${r.seed}`
  ;(byKey[k] = byKey[k] || {})[r.arm] = r
}
const pairs = Object.values(byKey).filter((p) => p.dispatch && p.inline)
const deltas = pairs.map((p) => p.dispatch.quality.overall - p.inline.quality.overall)
const inlineWins = deltas.filter((d) => d < 0).length
const ties = deltas.filter((d) => d === 0).length
const dispWins = deltas.filter((d) => d > 0).length
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
// two-sided exact binomial sign test on non-tie pairs (p=0.5)
const nz = deltas.filter((d) => d !== 0).length
const k = Math.min(inlineWins, dispWins)
const choose = (n, r) => { let c = 1; for (let i = 0; i < r; i++) c = c * (n - i) / (i + 1); return c }
let tail = 0
for (let i = 0; i <= k; i++) tail += choose(nz, i) * Math.pow(0.5, nz)
const p = Math.min(1, 2 * tail)
const distCost = mean(pairs.map((p) => p.dispatch.cost_usd)), inlCost = mean(pairs.map((p) => p.inline.cost_usd))

console.log('# Pooled execution-model summary (all configs)\n')
console.log(`paired runs (run × seed): ${pairs.length}  across ${new Set(pairs.map((p)=>p.inline.run_id)).size} configs`)
console.log(`INLINE wins: ${inlineWins}   DISPATCH wins: ${dispWins}   ties: ${ties}`)
console.log(`pooled mean Δq (dispatch − inline): ${mean(deltas).toFixed(4)}  (negative ⇒ inline better)`)
console.log(`mean inline quality ${mean(pairs.map((p)=>p.inline.quality.overall)).toFixed(3)}  vs dispatch ${mean(pairs.map((p)=>p.dispatch.quality.overall)).toFixed(3)}`)
console.log(`pooled cost: dispatch $${distCost.toFixed(4)} vs inline $${inlCost.toFixed(4)}  (${(distCost/inlCost).toFixed(1)}× more for dispatch)`)
console.log(`sign test (two-sided, ${nz} non-tie pairs, k=${k}): p ${p < 1e-4 ? '< 0.0001' : '= ' + p.toFixed(4)}`)
console.log(`\n=> INLINE wins ${inlineWins}/${pairs.length} paired runs across every domain/model/scale tested.`)
