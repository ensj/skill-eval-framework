// Generate a Workflow launcher that calls compose-exec/xm.js with a corpus file's config embedded
// (avoids pasting a big corpus into the Workflow tool call; keeps corpus-*.json the single source).
// Usage: node compose-exec/mklaunch.mjs <corpus.json> <model> <seeds> <out.js> [judge]
import { readFileSync, writeFileSync } from 'node:fs'
const [corpusPath, model = 'sonnet', seeds = '2', out, judge = model] = process.argv.slice(2)
if (!corpusPath || !out) { console.error('usage: mklaunch.mjs <corpus.json> <model> <seeds> <out.js> [judge]'); process.exit(1) }
const c = JSON.parse(readFileSync(corpusPath, 'utf8'))
const maxVerify = process.env.MAX_VERIFY ? Number(process.env.MAX_VERIFY) : undefined
const tiers = process.env.TIERS ? JSON.parse(process.env.TIERS) : undefined   // e.g. '{"distill":"haiku","verify":"haiku"}'
const cfg = { question: c.question, today: c.today, model, judge, seeds: Number(seeds), groundTruth: c.groundTruth, corpus: c.corpus, ...(maxVerify ? { maxVerify } : {}), ...(tiers ? { tiers } : {}) }
const js = `// AUTO-GENERATED launcher (compose-exec/mklaunch.mjs) from ${corpusPath}. Do not edit.
export const meta = { name: 'xm-launch', description: 'run compose-exec/xm.js with embedded corpus', phases: [{ title: 'run' }] }
const CFG = ${JSON.stringify(cfg)}
return await workflow({ scriptPath: 'compose-exec/xm.js' }, CFG)
`
writeFileSync(out, js)
console.log(`wrote ${out} (corpus=${corpusPath} sources=${c.corpus.length} model=${model} judge=${judge} seeds=${seeds})`)
