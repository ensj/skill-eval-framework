// Paired-bootstrap analysis of execution-model runs (DISPATCH vs INLINE). Pairs by
// (run_id, seed, corpus) so each pair shares the same corpus + judge draw. Pooling across loops
// with the SAME config (model+judge+corpus) grows n. Usage: node compose-exec/xa.mjs [filter]
import { readFileSync } from 'node:fs'

const filter = process.argv[2] || ''
let rows = []
try { rows = readFileSync('ledger/xm-runs.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) }
catch { console.error('no ledger/xm-runs.jsonl yet'); process.exit(0) }

const sig = (r) => `model=${r.config.model} judge=${r.config.judge}/${r.config.judge_version} corpus=${r.corpus} note=${r.note || ''}`
const groups = {}
for (const r of rows) {
  const g = sig(r)
  if (filter && !g.includes(filter) && !(r.note || '').includes(filter)) continue
  ;(groups[g] = groups[g] || []).push(r)
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
function bootstrapCI(deltas, B = 5000) {
  if (deltas.length < 2) return null
  let seed = 12345
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
  const means = []
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < deltas.length; i++) s += deltas[Math.floor(rnd() * deltas.length)]; means.push(s / deltas.length) }
  means.sort((a, b) => a - b)
  return { lo: means[Math.floor(B * 0.025)], hi: means[Math.floor(B * 0.975)] }
}

console.log('# execution-model paired-bootstrap analysis (DISPATCH − INLINE)\n')
for (const [g, rs] of Object.entries(groups)) {
  const byKey = {}
  for (const r of rs) { const k = `${r.run_id}#${r.seed}`; (byKey[k] = byKey[k] || {})[r.arm] = r }
  const pairs = Object.values(byKey).filter(p => p.dispatch && p.inline)
  if (!pairs.length) continue
  const dQ = pairs.map(p => p.dispatch.quality.overall - p.inline.quality.overall)
  const ci = bootstrapCI(dQ)
  const dispQ = mean(pairs.map(p => p.dispatch.quality.overall))
  const inlQ = mean(pairs.map(p => p.inline.quality.overall))
  const dispCost = mean(pairs.map(p => p.dispatch.cost_usd)), inlCost = mean(pairs.map(p => p.inline.cost_usd))
  const dispAg = mean(pairs.map(p => p.dispatch.n_agents)), inlAg = mean(pairs.map(p => p.inline.n_agents))
  console.log(`## ${g}  (n=${pairs.length} pairs)`)
  console.log(`dispatch q=${dispQ.toFixed(3)}  inline q=${inlQ.toFixed(3)}  Δq=${mean(dQ).toFixed(3)}` +
    (ci ? `  95% CI [${ci.lo.toFixed(3)}, ${ci.hi.toFixed(3)}]  ${ci.lo > 0 ? '✓ DISPATCH wins' : ci.hi < 0 ? '✓ INLINE wins' : '~ tie (CI spans 0)'}` : '  (n<2, no CI)'))
  console.log(`cost: dispatch $${dispCost.toFixed(5)} (${dispAg.toFixed(1)} agents)  inline $${inlCost.toFixed(5)} (${inlAg.toFixed(1)} agents)  cost×=${(dispCost/inlCost).toFixed(1)}  q/$ dispatch=${(dispQ/dispCost).toFixed(0)} inline=${(inlQ/inlCost).toFixed(0)}`)
  for (const arm of ['dispatch', 'inline']) {
    const ds = pairs.map(p => p[arm].det).filter(Boolean)
    if (!ds.length) continue
    const m = (k) => { const xs = ds.map(d => d[k]).filter(v => v != null); return xs.length ? mean(xs).toFixed(3) : '—' }
    console.log(`  ${arm.padEnd(9)} det: coverage=${m('coverage')} false_refutation=${m('false_refutation')} falsehood=${m('falsehood')}`)
  }
  console.log()
}
