// src/styles/variants.ts
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { StyleDirection } from '../core/style'
import { buildStyledPrompt } from './build'

// Usage: node dist/styles/variants.js <config.json>
// config: { base_prompt: string, run_dir: string, styles: [{id, direction, instruction}] }
//
// For DETERMINISTIC styles (baseline + output-side) this writes <run_dir>/<id>/prompt.txt via
// buildStyledPrompt. PROMPT-SIDE prompts must already be frozen at <run_dir>/<id>/prompt.txt by
// patterns/restyle.js (run restyle first). Reads every style's prompt.txt and emits
// { variants: [{id, prompt}] } to stdout (the shape eval-sweep consumes).
const cfgPath = process.argv[2]
if (!cfgPath) { console.error('usage: variants <config.json>'); process.exit(1) }
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))

const variants = cfg.styles.map((s: { id: string; direction: StyleDirection; instruction: string }) => {
  const dir = join(cfg.run_dir, s.id)
  const file = join(dir, 'prompt.txt')
  const deterministic = s.id === 'baseline' || s.direction === 'output'
  if (deterministic) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(file, buildStyledPrompt(cfg.base_prompt, s))
  }
  return { id: s.id, prompt: readFileSync(file, 'utf8') }
})

process.stdout.write(JSON.stringify({ variants }, null, 2) + '\n')
