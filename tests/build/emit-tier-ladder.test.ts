import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')

// A Workflow pattern uses top-level await/return + a leading `export const meta`, so a bare
// `node --check` rejects it ("Illegal return statement"). To still catch a duplicate top-level
// `const` from inlining cores side-by-side, reproduce the runtime's framing: demote meta, wrap the
// body in an async function, check as a module.
function checkInlined(path: string) {
  const body = readFileSync(path, 'utf8').replace(/^export const meta/m, 'const meta')
  const wrapped = `async function __check__(){\n${body}\n}\n`
  execFileSync('node', ['--check', '--input-type=module', '-'], { input: wrapped, stdio: ['pipe', 'pipe', 'pipe'] })
}

test('emitted tier-ladder (if present) is syntactically valid and import-free', () => {
  const p = join(ROOT, 'patterns/tier-ladder.js')
  if (!existsSync(p)) { expect(true).toBe(true); return }   // emitted in Task 4
  expect(() => checkInlined(p)).not.toThrow()
})
