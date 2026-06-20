import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { parsePackagedSkill, validatePackagedSkill, parseSteps } from './parse'

// Usage:
//   node dist/e2e/cli.js --validate [packaged-dir]   structural pass over packaged/*/SKILL.md (exit 1 if any fail)
//   node dist/e2e/cli.js --json <packaged-SKILL.md>  emit parsed JSON for the live-runner driver
const argv = process.argv.slice(2)
const mode = argv[0]

if (mode === '--json') {
  const file = argv[1]
  if (!file) { process.stderr.write('usage: cli.js --json <packaged-SKILL.md>\n'); process.exit(2) }
  const parsed = parsePackagedSkill(readFileSync(file, 'utf8'))
  process.stdout.write(JSON.stringify({ ...parsed, steps: parseSteps(parsed.procedure) }, null, 2) + '\n')
  process.exit(0)
}

if (mode === '--validate') {
  const dir = argv[1] ?? 'packaged'
  if (!existsSync(dir)) { process.stderr.write(`no packaged dir: ${dir}\n`); process.exit(1) }
  let bad = 0
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name, 'SKILL.md')
    if (!existsSync(p)) continue
    try {
      const issues = validatePackagedSkill(parsePackagedSkill(readFileSync(p, 'utf8')))
      if (issues.length) { bad++; process.stdout.write(`FAIL ${name}:\n  - ${issues.join('\n  - ')}\n`) }
      else process.stdout.write(`OK   ${name}\n`)
    } catch (err: any) {
      bad++; process.stdout.write(`FAIL ${name}: ${String((err && err.message) || err)}\n`)
    }
  }
  process.exit(bad ? 1 : 0)
}

process.stderr.write('usage: cli.js --validate [dir] | --json <file>\n')
process.exit(2)
