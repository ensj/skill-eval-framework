export interface RenderStep {
  alias: string
  kind: 'skill' | 'fanout' | 'fanin'
  skillId: string
  variant: string
  model?: string        // model the winning prompt was calibrated on (from winner.json), if known
  runTier?: string      // certified RUN tier from composition-tier-profile.json assignment, if present
  mapperSrc: string     // composition wiring — used to DERIVE the prose dependency line, never emitted
  prompt: string        // verbatim variant .md text
}
export interface SelfTestCase { id: string; input: unknown; assertions_yaml: string }
export interface QualityBar {
  value: number | null
  margin: number
  source: 'mu_pred' | 'profile' | 'none'
  provisional: boolean
  provisional_steps: string[]
}
export interface SelfTest { bar: QualityBar; rubric: string | null; cases: SelfTestCase[] }
export interface RenderInput {
  name: string
  description: string
  outputArtifact: string | null
  steps: RenderStep[]
  selfTest: SelfTest
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function joinNatural(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`
  return `${xs.slice(0, -1).join(', ')}, and ${xs[xs.length - 1]}`
}

// Translate a composition mapper into a plain-English dependency clause. The mapper is a pure function
// of the scope `{ ctx, ...priorAliases }`; we report which of those it actually reads — `ctx` becomes
// "the original input", each prior alias becomes "step N (`alias`)". The raw JS is never shown.
function dependencyClause(mapperSrc: string, priorAliases: string[]): string {
  const param = /^\s*\(?\s*([A-Za-z_$][\w$]*)/.exec(mapperSrc)?.[1] ?? 's'
  const refs = new Set<string>()
  const re = new RegExp(`\\b${param}\\.([A-Za-z_$][\\w$]*)`, 'g')
  for (let m = re.exec(mapperSrc); m; m = re.exec(mapperSrc)) refs.add(m[1]!)
  const parts: string[] = []
  if (refs.has('ctx')) parts.push('the original input')
  priorAliases.forEach((a, i) => { if (refs.has(a)) parts.push(`step ${i + 1} (\`${a}\`)`) })
  return parts.length ? joinNatural(parts) : 'the preceding steps'
}

// Pure: build a portable, self-contained SKILL.md from already-loaded composition data. No I/O.
export function renderPackagedSkill(input: RenderInput): string {
  const proc = input.steps
    .map((s, i) => {
      const head = `### ${i + 1}. ${cap(s.alias)}${s.kind === 'fanout' ? ' · fan out' : ''}`
      const src = `<!-- source: ${s.skillId} · variant ${s.variant}${s.runTier ? ` · run-tier ${s.runTier}` : ''} -->`
      const lines = [head, src]
      if (s.runTier) {
        // Certified run tier (SP2 assembly) — the model to actually run this step on. The calibration
        // model (if known and different) is reported as provenance for the frozen prompt.
        const calib = s.model && s.model !== s.runTier ? ` The prompt below was calibrated on ${s.model}.` : ''
        lines.push(`_Model: ${s.runTier} — certified run tier (SP2 tier assembly); run this step on it.${calib}_`)
      } else if (s.model) {
        lines.push(`_Model: ${s.model} — the prompt below was calibrated on this model; run this step on it so the stamped quality bar holds._`)
      }
      lines.push(`_Depends on: ${dependencyClause(s.mapperSrc, input.steps.slice(0, i).map((p) => p.alias))}._`)
      if (s.kind === 'fanout') {
        // Dispatch-canonical (2026-06-19): one isolated subagent per item is the default — it matches
        // how the skill was measured and lets each item run on this step's model. Inline-per-item is a
        // uniform-model opt-in (see ## Execution). compose-exec shows inline can win on quality for a
        // uniform synthesis skill that fits one context; that case is the opt-in, not the default.
        lines.push("_Fan out: dispatch one isolated subagent per item — each item runs on this step's model (canonical). Only if this whole skill is single-model and the items fit one context may you process them inline in one pass instead (see ## Execution)._")
      }
      lines.push('', s.prompt, '')
      return lines.join('\n')
    })
    .join('\n')

  // Frontmatter `model` is skill-level (one model for the whole skill); only stamp it when every step
  // agrees. Prefer the certified RUN tiers when present (the model to run on); else the calibration
  // models. Mixed or partly-unknown stay per-step in the body, where they can differ honestly.
  const runTiers = input.steps.map((s) => s.runTier)
  const allHaveRunTier = runTiers.length > 0 && runTiers.every((t) => t)
  const effModels = allHaveRunTier ? runTiers : input.steps.map((s) => s.model)
  const uniformModel = effModels.length > 0 && effModels.every((m) => m && m === effModels[0]) ? effModels[0]! : null

  const frontmatter = ['---', `name: ${input.name}`, `description: ${input.description}`]
  if (uniformModel) frontmatter.push(`model: ${uniformModel}`)
  frontmatter.push('---')

  return [
    ...frontmatter,
    `# ${input.name}`,
    '',
    '> Packaged composition. Portable — follow the Procedure top to bottom; it has no dependency on the source framework.',
    '',
    '## Procedure',
    '',
    proc,
    '## Execution',
    '',
    '**Dispatch one subagent per step (canonical).** Run each step on the model named in its',
    "`Model:` line, and give it the inputs named in its `Depends on:` line — the original input",
    "and/or earlier steps' outputs. Carry each step's output forward under its name; a fan-out step",
    'dispatches one isolated subagent per item. This is the canonical execution: it matches how the',
    'skill was measured (per-step winners + the stamped quality bar) and is the only way the per-step',
    'models are honored.',
    '',
    '**Inline opt-in.** If — and only if — this skill is single-model (one `model:` in the frontmatter,',
    'so every step agrees) AND its working set fits one context, you MAY instead run the whole Procedure',
    'in a single context, carrying each output forward yourself. For a uniform synthesis skill this often',
    'matches dispatch quality at a fraction of the cost (measured: compose-exec). Do NOT run inline when',
    'the steps name different models — one context is one model, so per-step model directives cannot be',
    'honored inline.',
    '## Output',
    '',
    input.outputArtifact
      ? `The final artifact is \`${input.outputArtifact}\`.`
      : 'Produce the final artifact named in the last step.',
    '',
    '## Self-test (evals)',
    '',
    'The runner follows the Procedure on each case below, then checks the assertions and the quality bar.',
    '',
    '```json',
    JSON.stringify(input.selfTest, null, 2),
    '```',
    '',
  ].join('\n')
}
