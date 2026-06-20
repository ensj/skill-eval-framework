import { test, expect } from 'vitest'
import { renderPackagedSkill, type RenderInput } from '../../src/packager/render'

// Two steps: step 1 is calibrated (has a model) and reads only ctx; step 2 is a fanout that reads a
// prior step's output and has NO model on record. This exercises both model branches, the dependency
// prose, the fanout marker, and the "frontmatter model only when uniform" rule.
const input: RenderInput = {
  name: 'demo-comp',
  description: 'Use when you need to produce `schema.json`.',
  outputArtifact: 'schema.json',
  steps: [
    { alias: 'classify', kind: 'skill', skillId: 'classify-text', variant: 'v1-baseline',
      model: 'claude-haiku-4-5-20251001',
      mapperSrc: '(s) => ({ text: s.ctx.text })', prompt: 'Classify the input text.' },
    { alias: 'distillates', kind: 'fanout', skillId: 'distill-source', variant: 'v2-cot',
      mapperSrc: '(s) => s.classify.items.map((it) => ({ item: it, text: s.ctx.text }))',
      prompt: 'Distill the source into claims.' },
  ],
  selfTest: {
    bar: { value: 0.9, margin: 0.1, source: 'mu_pred', provisional: true, provisional_steps: ['classify'] },
    rubric: null,
    cases: [{ id: 'question', input: { text: 'What is X?' }, assertions_yaml: '- {type: file_exists, path: schema.json}\n' }],
  },
}

test('headers carry only the step alias — no skill id or variant label leaks into a header', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('### 1. Classify')
  expect(md).toContain('### 2. Distillates')
  // internal skill id / variant must never appear inside a ### header line
  expect(md).not.toMatch(/###[^\n]*classify-text/)
  expect(md).not.toMatch(/###[^\n]*v1-baseline/)
  expect(md).not.toMatch(/###[^\n]*v2-cot/)
})

test('no raw JS mapper wiring is dumped into the body', () => {
  const md = renderPackagedSkill(input)
  for (const s of input.steps) expect(md).not.toContain(s.mapperSrc)
  expect(md).not.toContain('Inputs:')
})

test('each step states its dependencies in plain prose', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('Depends on: the original input')   // step 1 reads ctx only
  expect(md).toContain('step 1 (`classify`)')              // step 2 reads s.classify
})

test('a calibrated step surfaces its model; an uncalibrated step shows none', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('Model: claude-haiku-4-5-20251001')
  expect(md.match(/_Model:/g)?.length).toBe(1)             // only step 1 has a model
})

test('a fanout step is marked in prose, not as a JS array map', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('### 2. Distillates · fan out')
  expect(md).toMatch(/_Fan out:/)
})

// Dispatch-canonical (2026-06-19 spec): the shipped skill must run the way it was measured — one
// subagent per step, per-step models honored. Inline is a uniform-model opt-in only.
test('the fanout line defaults to per-item dispatch, with inline as the uniform opt-in', () => {
  const md = renderPackagedSkill(input)
  const fan = md.split('\n').find((l) => l.startsWith('_Fan out:'))!
  expect(fan).toBeTruthy()
  expect(fan.toLowerCase()).toContain('subagent per item')   // dispatch is the stated default
  expect(fan.toLowerCase()).toContain('inline')              // inline named only as the opt-in
})

test('the Execution section is dispatch-canonical with a uniform-model inline opt-in', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('## Execution')
  expect(md.toLowerCase()).toContain('dispatch one subagent per step')   // canonical
  expect(md.toLowerCase()).toContain('opt-in')                            // inline framed as opt-in
  expect(md.toLowerCase()).toMatch(/single-model|one model/)             // the opt-in precondition
  // the Execution section sits between the Procedure and the Output
  expect(md.indexOf('## Procedure')).toBeLessThan(md.indexOf('## Execution'))
  expect(md.indexOf('## Execution')).toBeLessThan(md.indexOf('## Output'))
})

test('a composition with no fanout still gets an Execution section', () => {
  const noFan: RenderInput = { ...input, steps: input.steps.map((s) => ({ ...s, kind: 'skill' as const })) }
  expect(renderPackagedSkill(noFan)).toContain('## Execution')
})

test('frontmatter omits model when steps disagree (mixed / unknown)', () => {
  const md = renderPackagedSkill(input)
  const fm = /^---\n([\s\S]*?)\n---/.exec(md)![1]!
  expect(fm).not.toMatch(/^model:/m)
})

test('frontmatter sets model when every step shares one', () => {
  const uniform: RenderInput = { ...input, steps: input.steps.map((s) => ({ ...s, model: 'claude-haiku-4-5-20251001' })) }
  const fm = /^---\n([\s\S]*?)\n---/.exec(renderPackagedSkill(uniform))![1]!
  expect(fm).toMatch(/^model: claude-haiku-4-5-20251001$/m)
})

test('the verbatim frozen prompts are preserved', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('Classify the input text.')
  expect(md).toContain('Distill the source into claims.')
})

test('provenance is retained only as an invisible HTML comment', () => {
  const md = renderPackagedSkill(input)
  expect(md).toContain('<!-- source: classify-text · variant v1-baseline -->')
  expect(md).toContain('The final artifact is `schema.json`.')
})

test('Self-test JSON block round-trips to the input selfTest', () => {
  const md = renderPackagedSkill(input)
  const block = /```json\n([\s\S]*?)\n```/.exec(md)
  expect(block).not.toBeNull()
  expect(JSON.parse(block![1]!)).toEqual(input.selfTest)
})

// --- tier-aware: certified RUN tier (composition-tier-profile assignment) ---
test('runTier renders the certified-run-tier model line (with calibration provenance)', () => {
  const md = renderPackagedSkill({ ...input, steps: [
    { alias: 'verify', kind: 'skill', skillId: 'verify-claim', variant: 'v1-baseline',
      model: 'claude-haiku-4-5-20251001', runTier: 'sonnet',
      mapperSrc: '(s) => ({ claim: s.ctx.claim })', prompt: 'Verify.' },
  ]})
  expect(md).toMatch(/_Model: sonnet — certified run tier \(SP2 tier assembly\); run this step on it\. The prompt below was calibrated on claude-haiku-4-5-20251001\._/)
  expect(md).toContain('<!-- source: verify-claim · variant v1-baseline · run-tier sonnet -->')
})

test('mixed run tiers stay per-step — no uniform frontmatter model', () => {
  const md = renderPackagedSkill({ ...input, steps: [
    { alias: 'a', kind: 'skill', skillId: 'x', variant: 'v1-baseline', runTier: 'opus', mapperSrc: '(s)=>({})', prompt: 'A.' },
    { alias: 'b', kind: 'skill', skillId: 'y', variant: 'v1-baseline', runTier: 'sonnet', mapperSrc: '(s)=>({})', prompt: 'B.' },
  ]})
  const fm = md.slice(0, md.indexOf('\n# '))
  expect(fm).not.toMatch(/^model:/m)
  expect(md.match(/certified run tier/g)?.length).toBe(2)
})

test('uniform run tiers stamp a frontmatter model', () => {
  const md = renderPackagedSkill({ ...input, steps: [
    { alias: 'a', kind: 'skill', skillId: 'x', variant: 'v1-baseline', runTier: 'opus', mapperSrc: '(s)=>({})', prompt: 'A.' },
    { alias: 'b', kind: 'skill', skillId: 'y', variant: 'v1-baseline', runTier: 'opus', mapperSrc: '(s)=>({})', prompt: 'B.' },
  ]})
  const fm = md.slice(0, md.indexOf('\n# '))
  expect(fm).toMatch(/^model: opus$/m)
})
