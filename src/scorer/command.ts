import { spawnSync } from 'node:child_process'
import type { Assertion, AssertionResult } from './assertions'

type CommandAssertion = Extract<Assertion, { type: 'command' }>

export function runCommandAssertion(a: CommandAssertion, dir: string): AssertionResult {
  const weight = a.weight ?? 1.0
  const cwd = a.cwd ? `${dir}/${a.cwd}` : dir
  const res = spawnSync(a.cmd, { cwd, shell: true, encoding: 'utf8', timeout: 120_000 })
  const exit = res.status ?? -1
  const stdout = (res.stdout ?? '') + (res.stderr ?? '')
  const expectExit = a.expect_exit ?? 0
  if (exit !== expectExit) return { pass: false, detail: `exit ${exit} (expected ${expectExit})`, weight }
  if (a.stdout_pattern && !new RegExp(a.stdout_pattern, 'm').test(stdout)) {
    return { pass: false, detail: `stdout missing /${a.stdout_pattern}/`, weight }
  }
  return { pass: true, detail: `exit ${exit}`, weight }
}
