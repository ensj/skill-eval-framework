import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const PATTERNS = join(ROOT, 'patterns')

// The Workflow runtime wraps the emitted script in an async function, so the source legally uses
// top-level `await`/`return` and a leading `export const meta`. A bare `node --check file.js` rejects
// that as "Illegal return statement", so it cannot validate these files. To still catch the failures
// this guard is FOR — a duplicate top-level `const` introduced by inlining two cores side-by-side, or
// a truncated half-written emit — we reproduce the runtime's framing: demote `export const meta` to a
// plain `const`, wrap the body in an async function, and `node --check` that as a module. A `const`
// collision then surfaces as a real SyntaxError ("Identifier 'x' has already been declared"); the
// legit emits pass.
function checkPattern(path: string) {
  const body = readFileSync(path, 'utf8').replace(/^export const meta/m, 'const meta')
  const wrapped = `async function __check__(){\n${body}\n}\n`
  execFileSync('node', ['--check', '--input-type=module', '-'], { input: wrapped, stdio: ['pipe', 'pipe', 'pipe'] })
}

// Every emitted pattern is checked — not just the sweep. A pattern that exists but is unparseable
// must fail the suite, and an empty patterns/ dir is itself a failure (the build emits 10 of them).
const files = existsSync(PATTERNS) ? readdirSync(PATTERNS).filter((f) => f.endsWith('.js')).sort() : []

test('patterns/ contains emitted patterns', () => {
  expect(files.length).toBeGreaterThan(0)
})

test.each(files)('patterns/%s is syntactically valid JS when runtime-wrapped', (f) => {
  expect(() => checkPattern(join(PATTERNS, f))).not.toThrow()
})
