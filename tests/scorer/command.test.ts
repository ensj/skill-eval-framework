import { test, expect, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runCommandAssertion } from '../../src/scorer/command'

const dir = mkdtempSync(join(tmpdir(), 'cmd-'))

test('passes when exit code matches and stdout pattern present', () => {
  const r = runCommandAssertion({ type: 'command', cmd: 'echo passed', expect_exit: 0, stdout_pattern: 'passed' }, dir)
  expect(r.pass).toBe(true)
})

test('fails when exit code differs', () => {
  const r = runCommandAssertion({ type: 'command', cmd: 'exit 3', expect_exit: 0 }, dir)
  expect(r.pass).toBe(false)
  expect(r.detail).toMatch(/exit 3/)
})

test('fails when stdout pattern absent', () => {
  const r = runCommandAssertion({ type: 'command', cmd: 'echo hi', expect_exit: 0, stdout_pattern: 'bye' }, dir)
  expect(r.pass).toBe(false)
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})
