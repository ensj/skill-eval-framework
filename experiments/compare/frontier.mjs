// Consolidated cross-loop summary of the h2h ledger: orchestration vs deep-research across
// domains × model tiers × methodology versions. Reads ledger/h2h.jsonl (per-arm aggregates).
// Usage: node compare/frontier.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const rows = readFileSync('ledger/h2h.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
const domain = (q) => /GPAI|AI Act/i.test(q) ? 'EU-AI-Act' : /battery|batteries/i.test(q) ? 'batteries' : /Hubble/i.test(q) ? 'hubble' : 'other'
const tier = (c) => (c.A || '').includes('opus') ? 'opus' : (c.A || '').includes('sonnet') ? 'sonnet' : (c.A || '').includes('haiku') ? 'haiku' : '?'

// a run used the corpus-grounded judge if tagged OR its note says so (tags were added at loop 6,
// so earlier corpus-grounded runs like loop 5 are only identifiable via the note).
const isCG = (r) => (r.config.judge_version || '').includes('corpus-grounded') || (r.note || '').includes('corpus-grounded')

// group by run_id (one h2h run = one orch row + one deep row)
const byRun = {}
for (const r of rows) { (byRun[r.run_id] = byRun[r.run_id] || {})[r.arm] = r }

const lines = []
lines.push('# h2h consolidated frontier — research-orchestration vs deep-research\n')
lines.push('| run | domain | tier | judge_ver | verify | orch q | deep q | Δq | orch cov | deep cov | orch falseRefut | deep falseRefut | winner |')
lines.push('|-----|--------|------|-----------|--------|--------|--------|----|---------|---------|----------------|----------------|--------|')
const wins = { orchestration: 0, 'deep-research': 0, tie: 0 }
for (const [rid, p] of Object.entries(byRun)) {
  const o = p.orchestration, d = p['deep-research']
  if (!o || !d) continue
  const dq = +(o.quality_mean - d.quality_mean).toFixed(3)
  const w = Math.abs(dq) < 0.03 ? 'tie' : dq > 0 ? 'orchestration' : 'deep-research'
  wins[w]++
  const jv = isCG(o) ? 'cg' : 'reality'
  const vv = (o.config.verify_variant || 'legacy').replace('credibility-aware-', 'cred-')
  lines.push(`| ${rid.slice(0, 10)} | ${domain(o.question)} | ${tier(o.config)} | ${jv} | ${vv} | ${o.quality_mean} | ${d.quality_mean} | ${dq} | ${o.det_coverage_mean ?? '—'} | ${d.det_coverage_mean ?? '—'} | ${o.det_false_refutation_mean ?? '—'} | ${d.det_false_refutation_mean ?? '—'} | ${w} |`)
}
lines.push(`\n**Tally:** orchestration ${wins.orchestration}, deep-research ${wins['deep-research']}, tie ${wins.tie} (Δq threshold 0.03)\n`)

// methodology note: only rows scored with the corpus-grounded judge are directly comparable on judge q
const cg = Object.values(byRun).filter(p => p.orchestration && p['deep-research'] && isCG(p.orchestration))
if (cg.length) {
  const m = (arr, k) => +(arr.reduce((s, p) => s + p[k.arm][k.f], 0) / arr.length).toFixed(3)
  lines.push('## corpus-grounded-judge runs only (directly comparable)')
  lines.push(`orchestration mean q=${m(cg, { arm: 'orchestration', f: 'quality_mean' })}  deep-research mean q=${m(cg, { arm: 'deep-research', f: 'quality_mean' })}  (n=${cg.length} runs)`)
  lines.push(`orchestration mean det-coverage=${m(cg, { arm: 'orchestration', f: 'det_coverage_mean' })}  deep-research=${m(cg, { arm: 'deep-research', f: 'det_coverage_mean' })}`)
}
const out = lines.join('\n') + '\n'
writeFileSync('compare/FRONTIER.md', out)
console.log(out)
