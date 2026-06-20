// Persist an h2h workflow result: append per-arm rows to ledger/h2h.jsonl and write a report.
// Usage: node compare/persist.mjs <result.json> <run_id> <note>
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs'

const [, , resPath, runId, note = ''] = process.argv
let res = JSON.parse(readFileSync(resPath, 'utf8'))
// accept either a raw workflow result or a task-output wrapper {result: <json-or-string>}
if (res.result !== undefined) res = typeof res.result === 'string' ? JSON.parse(res.result) : res.result
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
const dir = `results/h2h-${stamp}`
mkdirSync(dir, { recursive: true })
mkdirSync('ledger', { recursive: true })

for (const s of res.summary) {
  appendFileSync('ledger/h2h.jsonl', JSON.stringify({
    run_id: runId, stamp, arm: s.arm, question: res.question,
    quality_mean: s.quality_mean, det_coverage_mean: s.det_coverage_mean ?? null,
    det_false_refutation_mean: s.det_false_refutation_mean ?? null,
    det_falsehood_mean: s.det_falsehood_mean ?? null,
    cost_usd_mean: s.cost_usd_mean,
    q_per_dollar: s.q_per_dollar, n_agents_mean: s.n_agents_mean, runs: s.runs,
    config: res.config, note,
  }) + '\n')
}

writeFileSync(`${dir}/result.json`, JSON.stringify(res, null, 2))

// raw per-run rows for the paired-bootstrap analyzer
for (const r of res.runs) {
  if (!r.quality) continue
  appendFileSync('ledger/h2h-runs.jsonl', JSON.stringify({
    run_id: runId, stamp, arm: r.arm, seed: r.seed, question: res.question,
    quality: r.quality.overall, subscores: r.quality.subscores,
    det_coverage: r.det_coverage ?? null, det: r.det ?? null, cost_usd: r.cost_usd, n_agents: r.n_agents,
    config: res.config, note,
  }) + '\n')
}

// markdown report
const rows = res.summary.map(s =>
  `| ${s.arm} | ${s.quality_mean} | ${s.det_coverage_mean ?? '—'} | ${s.det_false_refutation_mean ?? '—'} | ${s.det_falsehood_mean ?? '—'} | ${s.cost_usd_mean} | ${s.q_per_dollar} | ${s.n_agents_mean} | ${s.runs} |`).join('\n')
const subs = res.runs.filter(r => r.quality).map(r =>
  `- **${r.arm}#${r.seed}** q=${r.quality.overall.toFixed(3)} det=${r.det_coverage ?? '—'} acc=${r.quality.subscores.accuracy} cov=${r.quality.subscores.coverage} cit=${r.quality.subscores.citations} fresh=${r.quality.subscores.freshness} — ${r.quality.justification}`).join('\n')
const kills = res.runs.filter(r => r.kills && r.kills.length).map(r =>
  `- **${r.arm}#${r.seed}** killed ${r.kills.filter(k => k.killed).length}/${r.kills.length}: ` +
  r.kills.filter(k => k.killed).map(k => `"${k.claim}" (${k.refutes}/${k.votes})`).join('; ')).join('\n')
const md = `# h2h: ${res.question}

run_id ${runId} · ${note}
config: A=${res.config.A} verifyA=${res.config.verifyA} B=${res.config.B} judge=${res.config.judge} seeds=${res.config.seeds}

| arm | quality_mean | det_cov | det_false_refut | det_falsehood | cost_usd_mean | q/$ | n_agents | runs |
|-----|--------------|---------|-----------------|---------------|---------------|-----|----------|------|
${rows}

## per-run subscores (judge) + det coverage (deterministic)
${subs}

## arm-B adversarial-verify kills (false-refutation tracking)
${kills || '_(none)_'}
`
writeFileSync(`${dir}/report.md`, md)
console.log(`wrote ${dir}/report.md and appended ${res.summary.length} ledger rows`)
console.log(md)
