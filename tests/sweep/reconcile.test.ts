import { test, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { reconcileRows } from '../../src/sweep/reconcile'

// One real tuple on disk: artifact + assertions + judge.json, then rows that match / mismatch it.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'reconcile-'))
  const dir = join(root, 'tuples', 'tdeadbeef')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'out.json'), JSON.stringify({ category: 'question' }))
  const assertions = join(root, 'assertions.yaml')
  writeFileSync(assertions, [
    '- type: file_exists',
    '  path: out.json',
    '- type: jsonpath',
    '  path: out.json',
    '  query: $.category',
    '  equals: question',
    '- type: llm_judge',
    '  path: out.json',
    '  rubric: is it a question label',
  ].join('\n'))
  writeFileSync(join(dir, 'judge.json'), JSON.stringify([{ pass: true, score: 0.8 }]))
  // deterministic part = 1.0 (2/2), judge part = 0.8 -> merged (1.0 + 0.8) / 2 = 0.9
  return { dir, assertions }
}

test('reconcile passes when the relayed score matches the recomputed one', () => {
  const { dir, assertions } = fixture()
  const r = reconcileRows([{ variant: 'v1', case: 'c', seed: 0, score: 0.9, dir, assertions_path: assertions }])
  expect(r.failures).toEqual([])
  expect(r.checked).toBe(1)
})

test('reconcile fails on a relayed score that disk cannot reproduce', () => {
  const { dir, assertions } = fixture()
  const r = reconcileRows([{ variant: 'v1', case: 'c', seed: 0, score: 1.0, dir, assertions_path: assertions }])
  expect(r.failures).toHaveLength(1)
  expect(r.failures[0]).toContain('relayed 1')
})

test('reconcile fails when judges were deferred but judge.json is missing', () => {
  const { dir, assertions } = fixture()
  rmSync(join(dir, 'judge.json'))
  const r = reconcileRows([{ variant: 'v1', case: 'c', seed: 0, score: 0.9, dir, assertions_path: assertions }])
  expect(r.failures).toHaveLength(1)
  expect(r.failures[0]).toContain('judge.json')
})

test('reconcile fails on rows missing provenance fields', () => {
  const r = reconcileRows([{ variant: 'v1', case: 'c', seed: 0, score: 0.5 } as any])
  expect(r.failures).toHaveLength(1)
  expect(r.failures[0]).toContain('provenance')
})
