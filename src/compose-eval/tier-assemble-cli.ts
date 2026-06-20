import { readFileSync } from 'node:fs'
import { assembleDecision, type DecisionInput } from './tier-assemble'

const path = process.argv[2]
if (!path) { console.error('usage: tier-assemble-cli <input.json>'); process.exit(1) }
const input = JSON.parse(readFileSync(path, 'utf8')) as DecisionInput
console.log(JSON.stringify(assembleDecision(input)))
