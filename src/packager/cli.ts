import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { admissionViolations, admissionWarnings, readSkillWinner, type WinnerRecord } from '../core/grade'
import { renderPackagedSkill, type RenderStep, type SelfTestCase, type QualityBar } from './render'
import { resolveWinnerVariant } from './winner-variant'

// Usage: npx tsx src/packager/cli.ts <composition> [--allow-provisional] [--contract <id>] [--margin <n>]
// Introspects the composition (.ts), reads each step's winner.json + winning variant prompt, the
// composition's eval cases, and (optionally) a contract's rubric; computes the quality bar; writes
// packaged/<composition>/SKILL.md. Runs via tsx (like build.ts) because it dynamically imports .ts.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const argv = process.argv.slice(2)
const name = argv[0]
if (!name || name.startsWith('--')) {
  process.stderr.write('usage: cli.ts <composition> [--allow-provisional] [--contract <id>] [--margin <n>]\n')
  process.exit(2)
}
const allowProvisional = argv.includes('--allow-provisional')
const contractIx = argv.indexOf('--contract')
const contractId = contractIx >= 0 ? argv[contractIx + 1] : undefined
const marginIx = argv.indexOf('--margin')
const marginArg = marginIx >= 0 ? Number(argv[marginIx + 1]) : 0.1
const margin = Number.isFinite(marginArg) ? marginArg : 0.1

const compPath = join(ROOT, 'src/compositions', name, 'composition.ts')
if (!existsSync(compPath)) { process.stderr.write(`no composition: ${compPath}\n`); process.exit(1) }
const mod = await import(compPath)
const comp: any = Object.values(mod).find((v: any) => v && typeof v === 'object' && v.kind === 'composition')
if (!comp) { process.stderr.write(`no Composition export in ${compPath}\n`); process.exit(1) }
const steps: Array<{ kind: string; alias: string; skillId: string; mapperSrc: string }> = comp.node?.steps ?? []
if (!steps.length) { process.stderr.write(`composition ${name} has no steps\n`); process.exit(1) }

// Winners + admission gate. Shape-validated reads: a malformed winner.json is a hard error
// naming the file (it would otherwise flow through `as any` and skew the bar silently).
const winners: Record<string, WinnerRecord | undefined> = {}
for (const s of steps) {
  winners[s.skillId] = readSkillWinner(join(ROOT, 'src/skills', s.skillId, 'winner.json'))
}
const violations = admissionViolations(steps, winners)
if (violations.length && !allowProvisional) {
  process.stderr.write(
    `refusing to package '${name}' — uncalibrated steps:\n  - ${violations.join('\n  - ')}\n` +
    `run eval-sweep on each, or pass --allow-provisional.\n`,
  )
  process.exit(1)
}
const warnings = admissionWarnings(steps, winners)
if (warnings.length) process.stderr.write(`admission warnings:\n  - ${warnings.join('\n  - ')}\n`)
const provisional = violations.length > 0
const provisional_steps: string[] = []

// Certified RUN tiers from SP2 assembly (composition-tier-profile.json), keyed by composition alias.
// Absent → calibration-model behavior unchanged.
const runTierByAlias: Record<string, string> = {}
const tpPath = join(ROOT, 'src/compositions', name, 'composition-tier-profile.json')
if (existsSync(tpPath)) {
  const tp = JSON.parse(readFileSync(tpPath, 'utf8'))
  for (const [alias, tier] of Object.entries(tp.assignment ?? {})) {
    if (typeof tier === 'string') runTierByAlias[alias] = tier
  }
  if (Object.keys(runTierByAlias).length) {
    process.stderr.write(`tier-profile: run tiers ${JSON.stringify(runTierByAlias)} (status ${tp.status})\n`)
  }
}

// Per-step winning variant + its verbatim prompt.
const renderSteps: RenderStep[] = steps.map((s) => {
  const vdir = join(ROOT, 'src/skills', s.skillId, 'variants')
  const avail = existsSync(vdir) ? readdirSync(vdir).filter((f) => f.endsWith('.md')).sort() : []
  const variant: string = (() => {
    try {
      return resolveWinnerVariant(winners[s.skillId]?.variant ?? 'v1-baseline', avail)
    } catch (err: any) {
      process.stderr.write(`step ${s.skillId}: ${String(err?.message ?? err)}\n`)
      process.exit(1)
    }
  })()
  if (winners[s.skillId]?.grade !== 'calibrated') provisional_steps.push(s.alias)
  const prompt = readFileSync(join(vdir, `${variant}.md`), 'utf8').trim()
  const model = winners[s.skillId]?.reference_model
  const runTier = runTierByAlias[s.alias]
  return { alias: s.alias, kind: s.kind as RenderStep['kind'], skillId: s.skillId, variant, model, runTier, mapperSrc: s.mapperSrc, prompt }
})

// Quality bar: profile mean (if available) else product-of-winner-means, minus margin; null if any
// step lacks a measured score.
// (provisional + provisional_steps were populated by the steps.map above.)
const scores = steps.map((s) => winners[s.skillId]?.score)
let bar: QualityBar
if (scores.every((x) => typeof x === 'number')) {
  const muPred = (scores as number[]).reduce((a, b) => a * b, 1)
  bar = { value: Math.max(0, muPred - margin), margin, source: 'mu_pred', provisional, provisional_steps }
} else {
  bar = { value: null, margin, source: 'none', provisional, provisional_steps }
}
if (contractId) {
  const profPath = join(ROOT, 'src/compositions', contractId, 'composition-profile.json')
  if (existsSync(profPath)) {
    const prof = JSON.parse(readFileSync(profPath, 'utf8'))
    const m = (prof.methods ?? []).find((x: any) => x.method === name)
    if (m && typeof m.quality_mean === 'number') {
      bar = { value: Math.max(0, m.quality_mean - margin), margin, source: 'profile', provisional, provisional_steps }
    }
  }
}

// Rubric from the contract (optional).
let rubric: string | null = null
if (contractId) {
  const cPath = join(ROOT, 'src/compositions', contractId, 'contract.ts')
  if (existsSync(cPath)) {
    const cmod = await import(cPath)
    const c: any = Object.values(cmod).find((v: any) => v && typeof v === 'object' && typeof v.rubric === 'string')
    if (c) rubric = c.rubric
  }
}

// Eval cases from the composition's evals/ dir (input.json + raw assertions.yaml verbatim).
const evalsDir = join(ROOT, 'src/compositions', name, 'evals')
const cases: SelfTestCase[] = []
if (existsSync(evalsDir)) {
  for (const caseId of readdirSync(evalsDir).sort()) {
    const inputP = join(evalsDir, caseId, 'input.json')
    const aP = join(evalsDir, caseId, 'assertions.yaml')
    if (!existsSync(inputP) || !existsSync(aP)) continue
    cases.push({ id: caseId, input: JSON.parse(readFileSync(inputP, 'utf8')), assertions_yaml: readFileSync(aP, 'utf8') })
  }
}
if (!cases.length) console.warn(`warn: ${name}: no eval cases — packaged skill will have no self-test`)

// Final artifact name from the last step's contract (best-effort).
let outputArtifact: string | null = null
const last = steps[steps.length - 1]
if (last) {
  const lcPath = join(ROOT, 'src/skills', last.skillId, 'contract.ts')
  if (existsSync(lcPath)) {
    const lmod = await import(lcPath)
    const lskill: any = Object.values(lmod).find((v: any) => v && typeof v === 'object' && v.kind === 'skill')
    outputArtifact = lskill?.artifacts?.[0]?.name ?? null
  }
}

// Frontmatter description: a single-line "Use when…" trigger (Claude SKILL.md convention). Prefer the
// composition's authored .describe() text; otherwise derive from the final artifact. Either way, never
// framework jargon (no "composition"/"provisional"/step counts), and collapsed to one line (the e2e
// parser reads a single description line).
const authored = typeof comp.description === 'string' ? comp.description.replace(/\s+/g, ' ').trim() : ''
const description = authored
  || (outputArtifact ? `Use when you need to produce \`${outputArtifact}\`.` : `Use when you need to run the ${name} procedure.`)
const md = renderPackagedSkill({ name, description, outputArtifact, steps: renderSteps, selfTest: { bar, rubric, cases } })
const outDir = join(ROOT, 'packaged', name)
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'SKILL.md'), md)
console.log(`packaged → packaged/${name}/SKILL.md (${cases.length} cases, bar ${bar.value == null ? 'none' : bar.value}${provisional ? ', provisional' : ''})`)
