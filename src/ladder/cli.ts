import { readFileSync } from 'node:fs'
import { buildModelProfile, type SweepRung } from './ladder'
import { parseModelProfile } from '../core/model-profile'

// Usage: node dist/ladder/cli.js <input.json>
// input: { skill_id, success_bar, variance_ceiling, rungs: SweepRung[] }
// Builds the model profile, validates it, and prints it to stdout (redirect into model-profile.json).
const inputPath = process.argv[2]
if (!inputPath) { console.error('usage: ladder-cli <input.json>'); process.exit(1) }

const input = JSON.parse(readFileSync(inputPath, 'utf8')) as {
  skill_id: string; success_bar: number; variance_ceiling: number; rungs: SweepRung[]
}
const profile = buildModelProfile(input.skill_id, input.success_bar, input.variance_ceiling, input.rungs)
parseModelProfile(profile)   // throws if the built profile is malformed
process.stdout.write(JSON.stringify(profile, null, 2) + '\n')
