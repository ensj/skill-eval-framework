import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { harvestEffects } from './harvest'
import { readSweepRows, parseVariantStrategies, parseStrategyEffect, type VariantStrategies } from '../core/strategy-records'
import { STRATEGIES } from '../strategies/index'

// Usage: node dist/strategy-harvest/cli.js <ledger.jsonl> <skills-dir>
// Reads the ledger, reads each skill's variant-strategies.json under <skills-dir>, harvests
// (strategy×model) effects, prints them to stdout (redirect into strategy-effects.json).
// The ledger holds more than sweep rows (frontier rows carry a `kind`); non-sweep and malformed
// lines are skipped with a count to stderr, never a crash.
const ledgerPath = process.argv[2]
const skillsDir = process.argv[3]
if (!ledgerPath || !skillsDir) { console.error('usage: strategy-harvest <ledger.jsonl> <skills-dir>'); process.exit(1) }

const lines = readFileSync(ledgerPath, 'utf8').split('\n').filter((l) => l.trim().length > 0)
const { rows, skippedNonSweep, skippedMalformed } = readSweepRows(lines)
if (skippedNonSweep > 0 || skippedMalformed > 0) {
  console.error(`skipped ${skippedNonSweep} non-sweep rows, ${skippedMalformed} malformed rows`)
}
if (rows.length === 0) { console.error(`no valid sweep rows in ${ledgerPath}`); process.exit(1) }
const tagsBySkill: Record<string, VariantStrategies> = {}
for (const skill of [...new Set(rows.map((r) => r.skill))]) {
  const p = join(skillsDir, skill, 'variant-strategies.json')
  if (existsSync(p)) tagsBySkill[skill] = parseVariantStrategies(JSON.parse(readFileSync(p, 'utf8')))
}
const effects = harvestEffects(rows, tagsBySkill, STRATEGIES)
for (const e of effects) parseStrategyEffect(e)
process.stdout.write(JSON.stringify(effects, null, 2) + '\n')
