import { readFileSync } from 'node:fs'
import { buildCompositionProfile } from './frontier'
import { parseCompositionProfile, type MethodResult } from '../core/composition-profile'

// Usage: node dist/compose-eval/cli.js <input.json>
// input: { contract_id, effectiveness_fn, budget_tokens?, methods: MethodResult[] }
// Builds the profile, validates it, prints to stdout (redirect into composition-profile.json).
const inputPath = process.argv[2]
if (!inputPath) { console.error('usage: compose-eval-cli <input.json>'); process.exit(1) }

const input = JSON.parse(readFileSync(inputPath, 'utf8')) as {
  contract_id: string
  effectiveness_fn: 'quality_at_budget' | 'quality_per_cost'
  budget_tokens?: number
  methods: MethodResult[]
}
const profile = buildCompositionProfile(input.contract_id, input.methods, {
  effectiveness_fn: input.effectiveness_fn, budget_tokens: input.budget_tokens,
})
parseCompositionProfile(profile)   // throws if malformed
process.stdout.write(JSON.stringify(profile, null, 2) + '\n')
