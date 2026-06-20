import { test, expect } from 'vitest'
import { z } from 'zod'
import { defineSkill } from '../../src/core/skill'
import { seq, fanout, fanin, delegate } from '../../src/core/combinators'
import { compose } from '../../src/core/compose'
import { emitComposition } from '../../src/core/emit'

const classify = defineSkill({ id: 'classify', input: z.object({ q: z.string() }), output: z.object({ t: z.string() }) })
const schema = defineSkill({ id: 'schema', input: z.object({ t: z.string() }), output: z.object({ s: z.string() }) })
const collect = defineSkill({ id: 'collect', input: z.array(z.object({ t: z.string() })), output: z.object({ all: z.string() }) })

const SANDBOX_SAFE = (js: string) => {
  expect(js).not.toMatch(/buildPrompt|SCHEMAS/)            // no undefined globals
  expect(js).not.toMatch(/\b(import|require)\b/)           // sandbox-safe
  expect(js).not.toMatch(/Date\.now|Math\.random|new Date\(/)
}

test('emits plain JS with meta, a sequential agent chain, and no imports', () => {
  const js = emitComposition('demo', seq(classify, schema))
  expect(js).toContain('export const meta')
  expect(js).toContain("name: 'demo'")
  expect(js).toMatch(/agent\(/)
  expect(js).toContain("'classify'")
  expect(js).toContain("'schema'")
  SANDBOX_SAFE(js)
})

test('emitComposition(compose) reads parsed args.skills + inlines mappers, sandbox-safe', () => {
  const A = defineSkill({ id: 'a', input: z.object({ text: z.string() }), output: z.object({ cat: z.string() }) })
  const B = defineSkill({ id: 'b', input: z.object({ cat: z.string(), text: z.string() }), output: z.object({ s: z.string() }) })
  const comp = compose<{ text: string }>()
    .step('a', A, (s) => ({ text: s.ctx.text }))
    .step('b', B, (s) => ({ cat: s.a.cat, text: s.ctx.text }))
    .build()
  const js = emitComposition('demo', comp)
  expect(js).toContain('export const meta')
  expect(js).toContain("'a'")
  expect(js).toContain("'b'")
  expect(js).toMatch(/\.skills\[/)              // prompts/schemas read from the parsed args' skills map
  expect(js).toMatch(/JSON\.parse\(args\)/)     // parses the JSON-string args
  SANDBOX_SAFE(js)
})

test('fanout emits an isolated per-element agent map via parallel(), sandbox-safe', () => {
  const js = emitComposition('fan', fanout(classify))
  expect(js).toContain('export const meta')
  expect(js).toMatch(/await parallel\(/)               // concurrent per-element agents
  expect(js).toMatch(/ctx\.map\(/)                     // maps over the input array
  expect(js).toContain("'classify'")
  expect(js).toMatch(/return r0/)                      // single composable result, no mid-pipeline return
  SANDBOX_SAFE(js)
})

test('fanin emits a single reducer agent over the whole array, sandbox-safe', () => {
  const js = emitComposition('reduce', fanin(collect))
  expect(js).toMatch(/agent\(fill\(A\.skills\['collect'\]\.prompt, ctx\)/)
  expect(js).not.toMatch(/parallel\(/)                 // reducer is one call, not a fan-out
  SANDBOX_SAFE(js)
})

test('seq nests fanout then fanin, threading one result into the next', () => {
  const js = emitComposition('pipe', seq(fanout(classify), fanin(collect)))
  expect(js).toMatch(/await parallel\(ctx\.map\(/)     // stage 1: fanout over ctx
  expect(js).toMatch(/A\.skills\['collect'\]\.prompt, r0/) // stage 2: reducer consumes fanout result r0
  expect(js).toMatch(/return r1/)
  SANDBOX_SAFE(js)
})

test('compose supports fanout steps with scope-access projections, sandbox-safe', () => {
  const plan = defineSkill({ id: 'plan', input: z.object({ q: z.string() }), output: z.object({ items: z.array(z.string()) }) })
  const work = defineSkill({ id: 'work', input: z.object({ x: z.string() }), output: z.object({ y: z.string() }) })
  const comp = compose<{ q: string }>()
    .step('plan', plan, (s) => ({ q: s.ctx.q }))
    .fanout('done', work, (s) => s.plan.items.map((x) => ({ x })))   // projection reads a prior step's output
    .build()
  const js = emitComposition('cf', comp)
  expect(js).toMatch(/scope\['plan'\] = r_plan/)        // skill step still binds into scope
  expect(js).toMatch(/await parallel\(/)                // fanout step maps in isolated agents
  expect(js).toMatch(/s\.plan\.items\.map/)             // projection over a prior alias is inlined
  expect(js).toContain("A.skills['done']")
  expect(js).toMatch(/return r_done/)
  SANDBOX_SAFE(js)
})

test('emitted composition carries a per-step model spread from args.skills', () => {
  const js = emitComposition('demo-model', seq(classify, schema))
  expect(js).toContain("A.skills['classify'].model")
  expect(js).toContain("A.skills['schema'].model")
  // still backward-compatible shape: schema + conditional model spread
  expect(js).toContain("A.skills['classify'].schema")
})

test('throws a clear error for not-yet-implemented combinators (delegate)', () => {
  // delegate branches share the classifier's INPUT type ({ q }); empty map is fine for an emit test.
  const route = delegate(classify, (c) => c.t, {} as Record<string, typeof classify>)
  expect(() => emitComposition('x', route)).toThrow(/delegate.*deferred/i)
})

test('emitted meta survives quotes and newlines in the composition name', () => {
  const src = emitComposition("a'b\nc", seq(classify, schema))
  expect(src).toContain("name: 'a\\'b\\nc'")
  // Must remain parseable JS — wrap in async to allow top-level await in Function constructor.
  expect(() => new Function(`return async function(){${src.replace(/^export /m, '')}}`)).not.toThrow()
})

test('delegate rejects an impure selector at construction (selectorSrc is inlined like a mapper)', () => {
  const outerRoute = 't' as string
  expect(() => delegate(classify, () => outerRoute, {} as Record<string, typeof classify>))
    .toThrow(/delegate[\s\S]*\bouterRoute\b/)
  // pure selector of its argument still constructs fine
  expect(() => delegate(classify, (c) => c.t, {} as Record<string, typeof classify>)).not.toThrow()
})
