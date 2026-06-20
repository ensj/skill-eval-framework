import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { buildE2EPattern, buildE2EDispatchPattern } from '../../src/build/build'

// Importing build.ts is side-effect-free (its emits run only under the direct-run guard), so the
// marker wiring is unit-testable without writing patterns/.
const out = buildE2EPattern()

test('the sweep merge core is inlined: marker replaced, mergeTupleScore defined AND called', () => {
  expect(out).not.toContain('@@INLINE_MERGE@@')
  expect(out).toMatch(/function mergeTupleScore\b/)
  // The scoring stage must CALL it — that is the whole point (same semantics as the sweep, no
  // hand-rolled `?? 0` re-implementation).
  expect(out.split('function mergeTupleScore')[1]).toContain('mergeTupleScore(')
})

test('scorer error / missing output become tuple failures, not fabricated zeros', () => {
  expect(out).toContain('scorer output missing')
  expect(out).toContain('scorer error')
  expect(out).not.toMatch(/scorer\?\.score \?\? 0/)
})

test('emitted pattern is sandbox-safe and valid JS under the runtime wrapping', () => {
  expect(out).not.toMatch(/\b(import|require)\b/)
  expect(out).not.toMatch(/Date\.now|Math\.random|new Date\(/)
  const body = out.replace(/^export const meta/m, 'const meta')
  const wrapped = `async function __check__(){\n${body}\n}\n`
  expect(() =>
    execFileSync('node', ['--check', '--input-type=module', '-'], { input: wrapped, stdio: ['pipe', 'pipe', 'pipe'] }),
  ).not.toThrow()
})

const disp = buildE2EDispatchPattern()

test('dispatch pattern: merge core inlined, mergeTupleScore defined AND called', () => {
  expect(disp).not.toContain('@@INLINE_MERGE@@')
  expect(disp).toMatch(/function mergeTupleScore\b/)
  expect(disp.split('function mergeTupleScore')[1]).toContain('mergeTupleScore(')
})

test('dispatch pattern dispatches per step on the step model and reads A.steps', () => {
  expect(disp).toContain('A.steps')
  expect(disp).toMatch(/step\.model/)
  expect(disp).toMatch(/agent\(/)
})

test('dispatch pattern is sandbox-safe and valid JS under runtime wrapping', () => {
  expect(disp).not.toMatch(/\b(import|require)\b/)
  expect(disp).not.toMatch(/Date\.now|Math\.random|new Date\(/)
  const body = disp.replace(/^export const meta/m, 'const meta')
  const wrapped = `async function __check__(){\n${body}\n}\n`
  expect(() =>
    execFileSync('node', ['--check', '--input-type=module', '-'], { input: wrapped, stdio: ['pipe', 'pipe', 'pipe'] }),
  ).not.toThrow()
})

test('dispatch pattern fans out per item via an expand step + parallel per-item agents', () => {
  const d = buildE2EDispatchPattern()
  expect(d).toMatch(/step\.isFanout/)     // fan-out branch present
  expect(d).toMatch(/parallel\(/)         // per-item dispatch
  expect(d).toMatch(/items/)              // expand subagent returns an items array
})
