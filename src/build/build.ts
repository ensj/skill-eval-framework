import ts from 'typescript'
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname, basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zodToJsonSchema } from 'zod-to-json-schema'
import { emitComposition } from '../core/emit'
import { admissionViolations, admissionWarnings, readSkillWinner, type WinnerRecord } from '../core/grade'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function assertSandboxSafe(file: string, code: string) {
  if (/\b(import|require)\b/.test(code)) throw new Error(`emit drift: ${file} contains import/require`)
  if (/Date\.now|Math\.random|new Date\(/.test(code)) throw new Error(`emit drift: ${file} uses a banned global`)
}

// Transpile a .ts module to sandbox JS and strip ESM `export ` keywords so its declarations
// become plain top-level definitions (the sweep references them as if global). Comments are
// removed: an inlined module's own doc-comment may mention a banned token (e.g. "Math.random is
// banned"), which would trip the literal-text assertSandboxSafe scan even though no banned call
// exists. Comments are inert once inlined, so dropping them keeps the guard strict and honest.
function transpileInline(absPath: string): string {
  return ts.transpileModule(readFileSync(absPath, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, isolatedModules: true, removeComments: true },
  }).outputText.replace(/^export /gm, '')
}

// Workflow ENTRY sources keep their `export const meta` + top-level await/return shape, but their
// comments are dropped for the same reason as transpileInline's: a comment mentioning a banned
// token would trip the literal-text assertSandboxSafe scan in the emitted file. The
// `// @@INLINE_*@@` markers are themselves comments, so they are smuggled through the transpile as
// string-literal expression statements and restored to comment form afterwards.
function transpileEntry(absPath: string): string {
  const src = readFileSync(absPath, 'utf8').replace(/^\/\/ (@@INLINE_[A-Z_]+@@)[ \t]*$/gm, '"$1";')
  const out = ts.transpileModule(src, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, isolatedModules: true, removeComments: true },
  }).outputText
  return out.replace(/^["'](@@INLINE_[A-Z_]+@@)["'];[ \t]*$/gm, '// $1')
}

// Top-level declaration names of a flat transpiled core module (line-anchored: inlined cores are
// emitted unindented). Duplicate `function` declarations across cores inlined into one function
// scope are LEGAL JS (last-one-wins), so node --check can't catch them — we must.
export function topLevelDeclNames(code: string): string[] {
  const names: string[] = []
  const re = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(code))) names.push((m[1] ?? m[2])!)
  return names
}

// Throw if two cores inlined into the same pattern declare the same top-level name.
export function assertNoDeclCollisions(pattern: string, cores: Array<[file: string, code: string]>): void {
  const seen = new Map<string, string>()
  for (const [file, code] of cores) {
    for (const name of topLevelDeclNames(code)) {
      const prev = seen.get(name)
      if (prev) throw new Error(`${pattern}: duplicate top-level declaration '${name}' in ${file} (already declared in ${prev})`)
      seen.set(name, file)
    }
  }
}

// Crash-safe emit: write to a sibling temp file, then rename (atomic on POSIX). A crash mid-write
// can no longer leave a truncated pattern/schema in place of the committed one.
function writeFileAtomic(path: string, data: string): void {
  const tmp = join(dirname(path), `.tmp-${basename(path)}`)
  writeFileSync(tmp, data)
  renameSync(tmp, path)
}

// NOTE (Task 0 spike finding): the Workflow runtime format (`export const meta` + top-level
// await/return) is NOT valid ESM, so esbuild rejects it. TypeScript's transpileModule strips
// types while preserving that exact structure and emits zero imports.
function emitSweep() {
  const entry = join(ROOT, 'src/sweep/eval-sweep.workflow.ts')
  if (!existsSync(entry)) { console.log('skip sweep emit (no source yet)'); return }
  const sweepJs = transpileEntry(entry)
  // Inline the unit-tested pure cores (no imports allowed in the sandbox), AFTER the
  // `export const meta` statement that the Workflow runtime requires to come first. The source
  // carries `// @@INLINE_*@@` markers; replacing them (not prepending) keeps meta first.
  const inlines: Array<[string, string]> = [
    ['// @@INLINE_AGGREGATE@@', 'src/sweep/aggregate.ts'],
    ['// @@INLINE_SEQUENTIAL@@', 'src/sweep/sequential.ts'],
    ['// @@INLINE_SATURATION@@', 'src/sweep/saturation.ts'],
    ['// @@INLINE_MERGE@@', 'src/sweep/merge.ts'],
    ['// @@INLINE_VERDICT@@', 'src/sweep/verdict.ts'],
  ]
  const cores: Array<[string, string]> = inlines.map(([, rel]) => [rel, transpileInline(join(ROOT, rel))])
  assertNoDeclCollisions('patterns/eval-sweep.js', cores)
  let out = sweepJs
  for (let i = 0; i < inlines.length; i++) {
    const marker = inlines[i]![0]
    if (!out.includes(marker)) throw new Error(`emitSweep: marker ${marker} missing from transpiled sweep`)
    out = out.replace(marker, cores[i]![1])
    if (out.includes(marker)) throw new Error(`emitSweep: failed to replace ${marker}`)
  }
  if (!/function buildLeaderboard\b/.test(out)) {
    throw new Error('emitSweep: aggregate inlining failed (helpers absent)')
  }
  assertSandboxSafe('patterns/eval-sweep.js', out)
  mkdirSync(join(ROOT, 'patterns'), { recursive: true })
  writeFileAtomic(join(ROOT, 'patterns/eval-sweep.js'), out)
  console.log('emitted patterns/eval-sweep.js')
}

function emitTierLadder() {
  const entry = join(ROOT, 'src/sweep/tier-ladder.workflow.ts')
  if (!existsSync(entry)) { console.log('skip tier-ladder emit (no source yet)'); return }
  const tlJs = transpileEntry(entry)
  const inlines: Array<[string, string]> = [
    ['// @@INLINE_AGGREGATE@@', 'src/sweep/aggregate.ts'],
    ['// @@INLINE_SEQUENTIAL@@', 'src/sweep/sequential.ts'],
    ['// @@INLINE_SATURATION@@', 'src/sweep/saturation.ts'],
    ['// @@INLINE_MERGE@@', 'src/sweep/merge.ts'],
    ['// @@INLINE_TIER_LADDER@@', 'src/sweep/tier-ladder.ts'],
  ]
  const cores: Array<[string, string]> = inlines.map(([, rel]) => [rel, transpileInline(join(ROOT, rel))])
  assertNoDeclCollisions('patterns/tier-ladder.js', cores)
  let out = tlJs
  for (let i = 0; i < inlines.length; i++) {
    const marker = inlines[i]![0]
    if (!out.includes(marker)) throw new Error(`emitTierLadder: marker ${marker} missing from transpiled workflow`)
    out = out.replace(marker, cores[i]![1])
    if (out.includes(marker)) throw new Error(`emitTierLadder: failed to replace ${marker}`)
  }
  if (!/function selectTier\b/.test(out)) throw new Error('emitTierLadder: tier-ladder inlining failed (selectTier absent)')
  assertSandboxSafe('patterns/tier-ladder.js', out)
  mkdirSync(join(ROOT, 'patterns'), { recursive: true })
  writeFileAtomic(join(ROOT, 'patterns/tier-ladder.js'), out)
  console.log('emitted patterns/tier-ladder.js')
}

// Build the e2e pattern body: transpile the entry and inline the sweep's merge core so the
// packaged-skill gate scores tuples with the SAME semantics as the sweep (mergeTupleScore),
// not a hand-rolled re-implementation. Exported so the marker wiring is unit-testable without
// writing patterns/ (tests/e2e/emit.test.ts); emitE2E does the actual write.
export function buildE2EPattern(): string {
  const js = transpileEntry(join(ROOT, 'src/e2e/e2e.workflow.ts'))
  const cores: Array<[string, string]> = [['src/sweep/merge.ts', transpileInline(join(ROOT, 'src/sweep/merge.ts'))]]
  assertNoDeclCollisions('patterns/test-packaged.js', cores)
  const marker = '// @@INLINE_MERGE@@'
  if (!js.includes(marker)) throw new Error(`emitE2E: marker ${marker} missing from transpiled workflow`)
  const out = js.replace(marker, cores[0]![1])
  if (out.includes(marker)) throw new Error(`emitE2E: failed to replace ${marker}`)
  if (!/function mergeTupleScore\b/.test(out)) throw new Error('emitE2E: merge inlining failed (mergeTupleScore absent)')
  assertSandboxSafe('patterns/test-packaged.js', out)
  return out
}

function emitE2E() {
  if (!existsSync(join(ROOT, 'src/e2e/e2e.workflow.ts'))) { console.log('skip e2e emit (no source yet)'); return }
  const js = buildE2EPattern()
  mkdirSync(join(ROOT, 'patterns'), { recursive: true })
  writeFileAtomic(join(ROOT, 'patterns/test-packaged.js'), js)
  console.log('emitted patterns/test-packaged.js')
}

export function buildE2EDispatchPattern(): string {
  const js = transpileEntry(join(ROOT, 'src/e2e/e2e-dispatch.workflow.ts'))
  const cores: Array<[string, string]> = [['src/sweep/merge.ts', transpileInline(join(ROOT, 'src/sweep/merge.ts'))]]
  assertNoDeclCollisions('patterns/test-packaged-dispatch.js', cores)
  const marker = '// @@INLINE_MERGE@@'
  if (!js.includes(marker)) throw new Error(`emitE2EDispatch: marker ${marker} missing from transpiled workflow`)
  const out = js.replace(marker, cores[0]![1])
  if (out.includes(marker)) throw new Error(`emitE2EDispatch: failed to replace ${marker}`)
  if (!/function mergeTupleScore\b/.test(out)) throw new Error('emitE2EDispatch: merge inlining failed (mergeTupleScore absent)')
  assertSandboxSafe('patterns/test-packaged-dispatch.js', out)
  return out
}

function emitE2EDispatch() {
  if (!existsSync(join(ROOT, 'src/e2e/e2e-dispatch.workflow.ts'))) { console.log('skip e2e-dispatch emit (no source yet)'); return }
  const js = buildE2EDispatchPattern()
  mkdirSync(join(ROOT, 'patterns'), { recursive: true })
  writeFileAtomic(join(ROOT, 'patterns/test-packaged-dispatch.js'), js)
  console.log('emitted patterns/test-packaged-dispatch.js')
}

function emitRestyle() {
  const entry = join(ROOT, 'src/styles/restyle.workflow.ts')
  if (!existsSync(entry)) { console.log('skip restyle emit (no source yet)'); return }
  const js = transpileEntry(entry)
  assertSandboxSafe('patterns/restyle.js', js)
  mkdirSync(join(ROOT, 'patterns'), { recursive: true })
  writeFileAtomic(join(ROOT, 'patterns/restyle.js'), js)
  console.log('emitted patterns/restyle.js')
}

async function emitSchemas() {
  const skillsDir = join(ROOT, 'src/skills')
  if (!existsSync(skillsDir)) return
  for (const id of readdirSync(skillsDir)) {
    const contractPath = join(skillsDir, id, 'contract.ts')
    if (!existsSync(contractPath)) continue
    const mod = await import(contractPath)
    const schema = zodToJsonSchema(mod.output, { target: 'jsonSchema7' })
    mkdirSync(join(ROOT, 'schemas'), { recursive: true })
    writeFileAtomic(join(ROOT, 'schemas', `${id}.schema.json`), JSON.stringify(schema, null, 2) + '\n')
    console.log(`emitted schemas/${id}.schema.json`)
  }
}

async function emitCompositions() {
  const compsDir = join(ROOT, 'src/compositions')
  if (!existsSync(compsDir)) return                       // no-op until compositions exist (Task 7)
  for (const name of readdirSync(compsDir)) {
    const compPath = join(compsDir, name, 'composition.ts')
    if (!existsSync(compPath)) continue
    const mod = await import(compPath)
    const comp = Object.values(mod).find((v: any) => v && typeof v === 'object' && v.kind === 'composition')
    if (!comp) throw new Error(`emitCompositions: no Composition export in ${compPath}`)
    const steps: Array<{ skillId: string }> = (comp as any).node?.steps ?? []
    // Shape-validated reads (malformed winner.json => hard error naming the file). The admission
    // DECISION below stays warning-only.
    const winners: Record<string, WinnerRecord | undefined> = {}
    for (const s of steps) {
      winners[s.skillId] = readSkillWinner(join(ROOT, 'src/skills', s.skillId, 'winner.json'))
    }
    const violations = admissionViolations(steps, winners)
    if (violations.length) {
      console.warn(
        `⚠ admission: composition ${name} consumes uncalibrated skills:\n  - ` +
        violations.join('\n  - ') +
        `\n  (warning only for now; flip to a hard error once fixtures are calibrated)`,
      )
    }
    const warnings = admissionWarnings(steps, winners)
    if (warnings.length) {
      console.warn(`⚠ admission: composition ${name} notes:\n  - ` + warnings.join('\n  - '))
    }
    const js = emitComposition(name, comp as any)
    assertSandboxSafe(`patterns/${name}.js`, js)
    mkdirSync(join(ROOT, 'patterns'), { recursive: true })
    writeFileAtomic(join(ROOT, 'patterns', `${name}.js`), js)
    console.log(`emitted patterns/${name}.js`)
  }
}

// Run only when executed directly (`tsx src/build/build.ts`), not when imported by tests for
// the exported pure helpers above.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  emitSweep()
  emitTierLadder()
  emitE2E()
  emitE2EDispatch()
  emitRestyle()
  await emitSchemas()
  await emitCompositions()
}
