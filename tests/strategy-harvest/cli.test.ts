import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readSweepRows } from '../../src/core/strategy-records'

const sweepLine = JSON.stringify({
  run_id: 'r1', skill: 'classify-text', model: 'haiku', variant: 'v1-baseline',
  mean: 0.9, stdev: 0.1, runs: 30, frozen_at: '2026-06-07',
})
const frontierLine = JSON.stringify({
  run_id: 'r2', kind: 'composition-frontier', contract: 'synthesis', method: 'synthesize-brief',
  model: 'haiku', quality_mean: 0.875, quality_stdev: 0.06,
})

test('readSweepRows keeps sweep rows, skips kind-bearing rows, counts malformed', () => {
  const lines = [sweepLine, frontierLine, 'not json at all', '{"run_id":"r3"}']
  const r = readSweepRows(lines)
  expect(r.rows).toHaveLength(1)
  expect(r.rows[0]!.skill).toBe('classify-text')
  expect(r.skippedNonSweep).toBe(1)   // frontier row (has kind)
  expect(r.skippedMalformed).toBe(2)  // bad JSON + parse-failed row without kind
})

test('readSweepRows on only non-sweep rows yields zero rows', () => {
  const r = readSweepRows([frontierLine])
  expect(r.rows).toHaveLength(0)
  expect(r.skippedNonSweep).toBe(1)
})

// CLI path against the COMMITTED ledger: must not crash on frontier rows (the verified live bug),
// must report skips to stderr, and must emit valid JSON effects.
test('harvest CLI runs clean against the committed ledger', () => {
  const repo = join(__dirname, '../..')
  const stdout = execFileSync(
    'npx', ['tsx', 'src/strategy-harvest/cli.ts', 'ledger/sweeps.jsonl', 'src/skills'],
    { cwd: repo, encoding: 'utf8' },
  )
  const effects = JSON.parse(stdout) as unknown[]
  expect(Array.isArray(effects)).toBe(true)
  expect(effects.length).toBeGreaterThan(0)
}, 60_000)

test('harvest CLI exits 1 with a clear message when no sweep rows exist', () => {
  const repo = join(__dirname, '../..')
  const dir = mkdtempSync(join(tmpdir(), 'harvest-cli-'))
  const ledger = join(dir, 'empty.jsonl')
  writeFileSync(ledger, frontierLine + '\n')
  let failed = false
  try {
    execFileSync('npx', ['tsx', 'src/strategy-harvest/cli.ts', ledger, 'src/skills'], { cwd: repo, encoding: 'utf8' })
  } catch (e) {
    failed = true
    const err = e as { status: number | null; stderr: string }
    expect(err.status).toBe(1)
    expect(err.stderr).toContain('no valid sweep rows')
    expect(err.stderr).toContain('skipped 1 non-sweep rows')
  }
  expect(failed).toBe(true)
}, 60_000)
