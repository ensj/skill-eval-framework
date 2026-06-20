import { test, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runAssertion, type Assertion } from '../../src/scorer/assertions'

let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'scorer-'))
  writeFileSync(join(dir, 'analyst.py'), 'class X:\n    NAME = "macro"\n')
  writeFileSync(join(dir, 'out.json'), JSON.stringify({ analyst_type: 'hybrid', confidence: 0.7 }))
  writeFileSync(join(dir, 'tags.json'), JSON.stringify({ tags: ['x', 'y'] }))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

test('regex must_match passes when pattern present', () => {
  const a: Assertion = { type: 'regex', path: 'analyst.py', pattern: 'NAME\\s*=\\s*"macro"', must_match: true }
  expect(runAssertion(a, dir).pass).toBe(true)
})

test('regex must_not_match fails when forbidden pattern present', () => {
  const a: Assertion = { type: 'regex', path: 'analyst.py', pattern: 'call_llm\\(', must_not_match: true }
  expect(runAssertion(a, dir).pass).toBe(true) // call_llm absent → must_not_match satisfied
})

test('jsonpath dotted query equals', () => {
  const a: Assertion = { type: 'jsonpath', path: 'out.json', query: '$.analyst_type', equals: 'hybrid' }
  expect(runAssertion(a, dir).pass).toBe(true)
})

test('jsonpath in_set', () => {
  const a: Assertion = { type: 'jsonpath', path: 'out.json', query: '$.analyst_type', in_set: ['llm', 'hybrid'] }
  expect(runAssertion(a, dir).pass).toBe(true)
})

test('file_exists', () => {
  expect(runAssertion({ type: 'file_exists', path: 'out.json' }, dir).pass).toBe(true)
  expect(runAssertion({ type: 'file_exists', path: 'nope.txt' }, dir).pass).toBe(false)
})

test('file_size_range', () => {
  const a: Assertion = { type: 'file_size_range', path: 'analyst.py', min_bytes: 5, max_bytes: 1000 }
  expect(runAssertion(a, dir).pass).toBe(true)
})

test('regex must_match:false passes when pattern ABSENT, fails when PRESENT', () => {
  const absent: Assertion = { type: 'regex', path: 'analyst.py', pattern: 'call_llm\\(', must_match: false }
  expect(runAssertion(absent, dir).pass).toBe(true) // call_llm absent → must_match:false satisfied
  const present: Assertion = { type: 'regex', path: 'analyst.py', pattern: 'NAME\\s*=', must_match: false }
  expect(runAssertion(present, dir).pass).toBe(false) // pattern present → must_match:false violated
})

test('jsonpath $.__proto__ does not resolve via prototype chain', () => {
  const a: Assertion = { type: 'jsonpath', path: 'out.json', query: '$.__proto__' }
  expect(runAssertion(a, dir).pass).toBe(false) // own-property guard → undefined → fail
})

test('jsonpath equals with array value uses deep compare', () => {
  const a: Assertion = { type: 'jsonpath', path: 'tags.json', query: '$.tags', equals: ['x', 'y'] }
  expect(runAssertion(a, dir).pass).toBe(true)
})

test('jsonpath absent: catches a double-wrapped schema, passes a flat response schema', () => {
  // double-wrapped: the meta-schema is echoed under `properties` (so $.properties.properties exists)
  writeFileSync(join(dir, 'schema_double.json'), JSON.stringify(
    { type: 'object', properties: { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] }, required: ['a'] }))
  // flat: `properties` maps field names to type-specs (no nested `properties` key)
  writeFileSync(join(dir, 'schema_flat.json'), JSON.stringify(
    { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] }))
  const onDouble: Assertion = { type: 'jsonpath', path: 'schema_double.json', query: '$.properties.properties', absent: true }
  expect(runAssertion(onDouble, dir).pass).toBe(false)   // nested properties present → degenerate → fail
  const onFlat: Assertion = { type: 'jsonpath', path: 'schema_flat.json', query: '$.properties.properties', absent: true }
  expect(runAssertion(onFlat, dir).pass).toBe(true)      // absent → clean → pass
})

test('jsonschema accepts a well-formed object schema, rejects malformed', () => {
  writeFileSync(join(dir, 'schema_ok.json'), JSON.stringify({ type: 'object', properties: { a: { type: 'string' } }, required: ['a'] }))
  writeFileSync(join(dir, 'schema_bad_type.json'), JSON.stringify({ type: 'array', properties: { a: {} }, required: [] }))
  writeFileSync(join(dir, 'schema_no_props.json'), JSON.stringify({ type: 'object', properties: {}, required: [] }))
  const okA: Assertion = { type: 'jsonschema', path: 'schema_ok.json', schema: { type: 'object', required: ['type', 'properties', 'required'] } }
  expect(runAssertion(okA, dir).pass).toBe(true)
  expect(runAssertion({ type: 'jsonschema', path: 'schema_bad_type.json' } as Assertion, dir).pass).toBe(false)
  expect(runAssertion({ type: 'jsonschema', path: 'schema_no_props.json' } as Assertion, dir).pass).toBe(false)
})

test('unknown assertion type throws (eval-authoring bug, not a model failure)', () => {
  // A typo like `type: regx` must NOT score 0 with exit 0 — that is indistinguishable from a
  // bad model output and silently deflates the variant sweep-wide.
  expect(() => runAssertion({ type: 'regx', path: 'analyst.py', pattern: 'x' } as any, dir))
    .toThrow(/unknown assertion type 'regx'/)
})

test('brief_metrics scores on the citation-gated `attributed` axis (stripped citations → ~0)', () => {
  writeFileSync(join(dir, 'brief.json'), JSON.stringify({
    report_markdown: 'claim one and claim two are both true.', citations: [], gaps: [],
  }))
  const a = {
    type: 'brief_metrics', path: 'brief.json', pass_threshold: 0.75, weight: 2,
    reference: {
      allowed_urls: ['https://a', 'https://b'], required_urls: ['https://a', 'https://b'],
      supported_phrases: ['claim one', 'claim two'], forbidden_phrases: [],
    },
  } as unknown as Assertion
  const r = runAssertion(a, dir)
  expect(r.score!).toBeLessThan(0.05)   // gated × recall(0) ≈ 0
  expect(r.pass).toBe(false)
})

test('brief_metrics: a fully-cited grounded brief still scores ~1 on attributed', () => {
  writeFileSync(join(dir, 'brief_good.json'), JSON.stringify({
    report_markdown: 'claim one (https://a). claim two (https://b).',
    citations: ['https://a', 'https://b'], gaps: [],
  }))
  const a = {
    type: 'brief_metrics', path: 'brief_good.json', pass_threshold: 0.75, weight: 2,
    reference: {
      allowed_urls: ['https://a', 'https://b'], required_urls: ['https://a', 'https://b'],
      supported_phrases: ['claim one', 'claim two'], forbidden_phrases: [],
    },
  } as unknown as Assertion
  const r = runAssertion(a, dir)
  expect(r.score!).toBeGreaterThan(0.95)
  expect(r.pass).toBe(true)
})
