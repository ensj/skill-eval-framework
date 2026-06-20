import { readFileSync } from 'node:fs'
import { test, expect } from 'vitest'
import { renderPackagedSkill, type RenderInput } from '../../src/packager/render'
import { parsePackagedSkill, validatePackagedSkill } from '../../src/e2e/parse'

const input: RenderInput = {
  name: 'demo-comp',
  description: 'desc',
  outputArtifact: 'schema.json',
  steps: [{ alias: 'classify', kind: 'skill', skillId: 'classify-text', variant: 'v1-baseline',
    mapperSrc: '(s) => ({ text: s.ctx.text })', prompt: 'Classify the input text.' }],
  selfTest: {
    bar: { value: 0.9, margin: 0.1, source: 'mu_pred', provisional: false, provisional_steps: [] },
    rubric: null,
    cases: [{ id: 'question', input: { text: 'What is X?' }, assertions_yaml: '- {type: file_exists, path: schema.json}\n' }],
  },
}

test('parse round-trips render output and validates clean', () => {
  const p = parsePackagedSkill(renderPackagedSkill(input))
  expect(p.name).toBe('demo-comp')
  expect(p.procedure).toContain('Classify the input text.')
  expect(p.selfTest).toEqual(input.selfTest)
  expect(validatePackagedSkill(p)).toEqual([])
})

test('validate flags a non-numeric bar and missing cases', () => {
  const p = parsePackagedSkill(renderPackagedSkill({
    ...input,
    selfTest: { bar: { value: null, margin: 0.1, source: 'none', provisional: true, provisional_steps: [] }, rubric: null, cases: [] },
  }))
  expect(validatePackagedSkill(p)).toContain('no eval cases')
})

test('parse throws on a file with no Self-test JSON block', () => {
  expect(() => parsePackagedSkill('---\nname: x\ndescription: y\n---\n# x\n\n## Procedure\n\ndo it\n')).toThrow()
})

test('the committed classify-then-schema package parses and validates', () => {
  const md = readFileSync(new URL('../../packaged/classify-then-schema/SKILL.md', import.meta.url), 'utf8')
  const p = parsePackagedSkill(md)
  expect(p.name).toBe('classify-then-schema')
  expect(p.selfTest.cases.length).toBe(3)
  expect(p.selfTest.bar.value).toBeCloseTo(0.9, 5)
  expect(validatePackagedSkill(p)).toEqual([])
})

import { parseSteps } from '../../src/e2e/parse'

test('parseSteps reverses the rendered step format (alias, model, fanout, prompt)', () => {
  const twoStep: RenderInput = {
    ...input,
    steps: [
      { alias: 'plan', kind: 'skill', skillId: 'decompose', variant: 'v1-baseline', model: 'opus',
        mapperSrc: '(s) => ({ q: s.ctx.text })', prompt: 'Plan the work.' },
      { alias: 'distillates', kind: 'fanout', skillId: 'distill', variant: 'v1-baseline', model: 'sonnet',
        mapperSrc: '(s) => s.plan.items.map((it) => ({ it }))', prompt: 'Distill one item.' },
    ],
  }
  const steps = parseSteps(parsePackagedSkill(renderPackagedSkill(twoStep)).procedure)
  expect(steps.length).toBe(2)
  expect(steps[0]).toMatchObject({ index: 1, alias: 'plan', model: 'opus', isFanout: false })
  expect(steps[0]!.prompt).toContain('Plan the work.')
  expect(steps[1]).toMatchObject({ index: 2, alias: 'distillates', model: 'sonnet', isFanout: true })
  expect(steps[1]!.prompt).toContain('Distill one item.')
})

test('parseSteps reads a runTier model line and a no-model step', () => {
  const mixed: RenderInput = {
    ...input,
    steps: [
      { alias: 'verify', kind: 'skill', skillId: 'verify', variant: 'v1-baseline', model: 'haiku',
        runTier: 'sonnet', mapperSrc: '(s) => ({ claim: s.ctx.text })', prompt: 'Verify.' },
      { alias: 'brief', kind: 'skill', skillId: 'brief', variant: 'v1-baseline',
        mapperSrc: '(s) => ({ v: s.verify })', prompt: 'Write the brief.' },
    ],
  }
  const steps = parseSteps(parsePackagedSkill(renderPackagedSkill(mixed)).procedure)
  expect(steps[0]!.model).toBe('sonnet')   // runTier is the model to RUN on
  expect(steps[1]!.model).toBeNull()       // no model line → null
})
