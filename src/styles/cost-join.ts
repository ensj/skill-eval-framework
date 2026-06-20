// src/styles/cost-join.ts
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { assembleMethodResults, type StyleTexts } from './assemble'
import { methodResultSchema } from '../core/composition-profile'

// Usage: node dist/styles/cost-join.js <config.json>
// config: { styles: [{id, direction}], leaderboard: [{variant, mean, stdev, runs}],
//           run_dir, artifact_name, cases: string[], seeds: number }
//
// Reads each style's frozen prompt (<run_dir>/<id>/prompt.txt) and its output artifacts
// (<run_dir>/<id>/<case>/<seed>/<artifact_name>) across cases x seeds, then emits a validated
// MethodResult[] to stdout (the input shape compose-eval/cli.js consumes).
const cfgPath = process.argv[2]
if (!cfgPath) { console.error('usage: cost-join <config.json>'); process.exit(1) }
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))

const texts: Record<string, StyleTexts> = {}
for (const s of cfg.styles as Array<{ id: string; direction: string }>) {
  const promptFile = join(cfg.run_dir, s.id, 'prompt.txt')
  const prompt = existsSync(promptFile) ? readFileSync(promptFile, 'utf8') : ''
  const artifacts: string[] = []
  for (const c of cfg.cases as string[]) {
    for (let k = 0; k < cfg.seeds; k++) {
      const af = join(cfg.run_dir, s.id, c, String(k), cfg.artifact_name)
      if (existsSync(af)) artifacts.push(readFileSync(af, 'utf8'))
      else console.error(`cost-join: missing artifact ${af} (skipped)`)
    }
  }
  texts[s.id] = { prompt, artifacts }
}

const methods = assembleMethodResults(cfg.styles, cfg.leaderboard, texts)
for (const m of methods) methodResultSchema.parse(m)   // throws on malformed output
process.stdout.write(JSON.stringify(methods, null, 2) + '\n')
