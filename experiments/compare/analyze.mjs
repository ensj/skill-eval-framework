// Paired-bootstrap analysis of h2h runs. Pairs orchestration vs deep-research by
// (run_id, seed) so each pair shares the same corpus+judge draw; bootstraps the mean
// paired quality delta to a 95% CI. Pooling across loops with the SAME config grows n.
// Usage: node compare/analyze.mjs [config_filter_substring]
import { readFileSync } from 'node:fs'

const filter = process.argv[2] || ''
const rows = readFileSync('ledger/h2h-runs.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)

// group by config signature so we don't pool sonnet runs with opus runs
// include judge version + verify variant so runs scored/produced differently never pool together
const sig = (c) => `A=${c.A} vA=${c.verifyA} B=${c.B} J=${c.judge}/${c.judge_version || 'legacy'} verify=${c.verify_variant || 'legacy'}`
const groups = {}
for (const r of rows) {
  const g = sig(r.config)
  if (filter && !g.includes(filter) && !(r.note || '').includes(filter)) continue
  groups[g] = groups[g] || []
  groups[g].push(r)
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
function bootstrapCI(deltas, B = 5000) {
  if (deltas.length < 2) return null
  // deterministic pseudo-random resample (no Math.random in workflows; here it's fine, but keep reproducible)
  let seed = 12345
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
  const means = []
  for (let b = 0; b < B; b++) {
    let s = 0
    for (let i = 0; i < deltas.length; i++) s += deltas[Math.floor(rnd() * deltas.length)]
    means.push(s / deltas.length)
  }
  means.sort((a, b) => a - b)
  return { lo: means[Math.floor(B * 0.025)], hi: means[Math.floor(B * 0.975)] }
}

console.log('# h2h paired-bootstrap analysis\n')
for (const [g, rs] of Object.entries(groups)) {
  const byKey = {}
  for (const r of rs) { const k = `${r.run_id}#${r.seed}`; (byKey[k] = byKey[k] || {})[r.arm] = r }
  const pairs = Object.values(byKey).filter(p => p.orchestration && p['deep-research'])
  if (!pairs.length) continue
  const dQ = pairs.map(p => p.orchestration.quality - p['deep-research'].quality)
  const dDet = pairs.filter(p => p.orchestration.det_coverage != null && p['deep-research'].det_coverage != null)
    .map(p => p.orchestration.det_coverage - p['deep-research'].det_coverage)
  const ci = bootstrapCI(dQ)
  const orchQ = mean(pairs.map(p => p.orchestration.quality))
  const drQ = mean(pairs.map(p => p['deep-research'].quality))
  console.log(`## ${g}  (n=${pairs.length} pairs)`)
  console.log(`orchestration q=${orchQ.toFixed(3)}  deep-research q=${drQ.toFixed(3)}  Δq=${mean(dQ).toFixed(3)}` +
    (ci ? `  95% CI [${ci.lo.toFixed(3)}, ${ci.hi.toFixed(3)}]  ${ci.lo > 0 ? '✓ orchestration wins' : ci.hi < 0 ? '✓ deep-research wins' : '~ tie (CI spans 0)'}` : '  (n<2, no CI)'))
  if (dDet.length) console.log(`det-coverage Δ=${mean(dDet).toFixed(3)} (orch ${mean(pairs.filter(p=>p.orchestration.det_coverage!=null).map(p=>p.orchestration.det_coverage)).toFixed(3)} vs dr ${mean(pairs.filter(p=>p['deep-research'].det_coverage!=null).map(p=>p['deep-research'].det_coverage)).toFixed(3)})`)
  // deterministic accuracy signals (judge-independent), per arm
  for (const arm of ['orchestration', 'deep-research']) {
    const ds = pairs.map(p => p[arm].det).filter(Boolean)
    if (!ds.length) continue
    const m = (k) => { const xs = ds.map(d => d[k]).filter(v => v != null); return xs.length ? mean(xs).toFixed(3) : '—' }
    console.log(`  ${arm.padEnd(14)} det: coverage=${m('coverage')} false_refutation=${m('false_refutation')} falsehood=${m('falsehood')}`)
  }
  console.log()
}
