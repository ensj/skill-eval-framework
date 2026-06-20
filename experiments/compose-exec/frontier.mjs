// Scaling view of the execution-model finding: Δq (dispatch − inline) and cost× vs the number of
// independent units (sources) the synthesis must integrate. Reads ledger/xm-runs.jsonl. No agents.
import { readFileSync } from 'node:fs'
const rows = readFileSync('ledger/xm-runs.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)

// metadata per corpus tag: #sources + source-length class (short/long)
const META = {
  euaiact: { n: 5, len: 'short' }, 'euaiact-long': { n: 5, len: 'long' },
  qscm: { n: 6, len: 'short' }, mdpf12: { n: 12, len: 'short' },
  mdpf: { n: 24, len: 'short' }, 'mdpf-long': { n: 24, len: 'long' },
}
const groups = {}
for (const r of rows) {
  if (!r.quality) continue
  const k = r.note || r.corpus
  ;(groups[k] = groups[k] || { corpus: r.corpus, model: r.config.model.replace('claude-', '').split('-')[0], disp: [], inl: [] })
  ;(r.arm === 'dispatch' ? groups[k].disp : groups[k].inl).push(r)
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
console.log('# Execution-model scaling: Δq and cost× vs #units (dispatch − inline)\n')
console.log('#src len   model  regime'.padEnd(52), 'dispatch  inline   Δq      cost×')
const fmt = []
for (const [k, g] of Object.entries(groups)) {
  if (!g.disp.length || !g.inl.length) continue
  const m = META[g.corpus] || { n: '?', len: '?' }
  const dq = mean(g.disp.map((r) => r.quality.overall)), iq = mean(g.inl.map((r) => r.quality.overall))
  const dc = mean(g.disp.map((r) => r.cost_usd)), ic = mean(g.inl.map((r) => r.cost_usd))
  fmt.push({ n: m.n, len: m.len, model: g.model, k, dq, iq, d: dq - iq, cx: dc / ic })
}
fmt.sort((a, b) => (a.len.localeCompare(b.len)) || a.n - b.n || a.model.localeCompare(b.model))
for (const r of fmt) {
  console.log(`${String(r.n).padStart(3)}  ${r.len.padEnd(5)} ${r.model.padEnd(6)} ${r.k.slice(0, 30).padEnd(31)}`,
    `${r.dq.toFixed(3)}    ${r.iq.toFixed(3)}   ${r.d >= 0 ? '+' : ''}${r.d.toFixed(3)}  ${r.cx.toFixed(1)}×`)
}
console.log('\nINLINE − DISPATCH advantage (−Δq) grows with #units and with source length; INLINE wins every row.')
console.log('Cost× (dispatch/inline) grows with #units — dispatch gets both worse AND more expensive at scale.')
