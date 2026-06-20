import { test, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  parseWinnerRecord, readSkillWinner, admissionViolations, admissionWarnings,
  winnerRecordSchema,
  type WinnerRecord,
} from '../../src/core/grade'

const valid = {
  variant: 'v1-baseline', run_id: '2026-06-06-x', score: 0.6, stdev: 0.1, frozen_at: '2026-06-06',
  reference_model: 'claude-opus-4-8', discrimination: 0.4, grade: 'calibrated',
}

// Narrow the parse result to a skill record (none of these fixtures carry contract_id).
function skillRec(raw: unknown): WinnerRecord {
  const r = parseWinnerRecord(raw)
  if ('contract_id' in r) throw new Error('expected a skill winner record')
  return r
}

test('parseWinnerRecord accepts a record without winner_mean (score is the winner mean)', () => {
  const r = skillRec(valid)
  expect(r.grade).toBe('calibrated')
  expect(r.score).toBe(0.6)
})

test('parseWinnerRecord accepts a legacy v1 record missing grade fields (lenient v1)', () => {
  // The earliest committed records (e.g. classify-text) predate grading entirely. They must
  // PARSE — admission still treats an absent grade as uncalibrated.
  const legacy = { variant: 'v1', run_id: 'x', score: 1, stdev: 0, frozen_at: '2026-06-06' }
  const r = skillRec(legacy)
  expect(r.grade).toBeUndefined()
  expect(r.score).toBe(1)
})

test('parseWinnerRecord rejects an unknown grade', () => {
  expect(() => parseWinnerRecord({ ...valid, grade: 'great' })).toThrow()
})

test('parseWinnerRecord rejects an outcome/grade inconsistency (underpowered cannot be calibrated)', () => {
  const bad = {
    ...valid, verdict_schema: 2, outcome: 'underpowered',
    ci: { lo: 0, hi: 0, halfWidth: 0 }, n_final: 12,
  }
  expect(() => parseWinnerRecord(bad)).toThrow(/outcome/)
  // The mapping verdictRecord can actually emit parses fine.
  const ok = { ...bad, grade: 'rejected' }
  expect(skillRec(ok).outcome).toBe('underpowered')
})

test('admissionViolations: all calibrated -> no violations', () => {
  const steps = [{ skillId: 'a' }, { skillId: 'b' }]
  const winners = { a: { grade: 'calibrated' as const }, b: { grade: 'calibrated' as const } }
  expect(admissionViolations(steps, winners)).toEqual([])
})

test('admissionViolations: flags uncalibrated, ungraded-v1, and missing winners', () => {
  const steps = [{ skillId: 'a' }, { skillId: 'b' }, { skillId: 'c' }, { skillId: 'd' }]
  const winners = { a: { grade: 'rejected' as const }, b: { grade: 'discriminating' as const }, d: {} }
  const v = admissionViolations(steps, winners)
  expect(v).toHaveLength(4)
  expect(v[0]).toContain("a: grade 'rejected'")
  expect(v[2]).toContain('c: no winner.json')
  expect(v[3]).toContain('ungraded')
})

test('parseWinnerRecord: a v1 record (no verdict_schema) still parses', () => {
  const r = skillRec(valid)                     // `valid` has no verdict_schema
  expect(r.verdict_schema).toBeUndefined()
  expect(r.grade).toBe('calibrated')
})

test('parseWinnerRecord: a v2 record requires outcome/ci/n_final', () => {
  const v2 = {
    ...valid, verdict_schema: 2, outcome: 'winner',
    ci: { lo: 0.1, hi: 0.3, halfWidth: 0.1 }, n_final: 40,
  }
  const r = skillRec(v2)
  expect(r.verdict_schema).toBe(2)
  expect(r.outcome).toBe('winner')
  expect(r.n_final).toBe(40)
})

test('parseWinnerRecord: a v2 record missing ci throws', () => {
  const bad = { ...valid, verdict_schema: 2, outcome: 'winner', n_final: 40 }
  expect(() => parseWinnerRecord(bad)).toThrow()
})

test('parseWinnerRecord: a v2 record missing grade fields throws (v2 keeps full strictness)', () => {
  const { grade: _g, ...noGrade } = valid as any
  const bad = { ...noGrade, verdict_schema: 2, outcome: 'winner', ci: { lo: 0.1, hi: 0.3, halfWidth: 0.1 }, n_final: 40 }
  expect(() => parseWinnerRecord(bad)).toThrow()
})

test('parseWinnerRecord: a composition frontier record (contract_id) parses', () => {
  const r = parseWinnerRecord({
    contract_id: 'synthesis', run_id: '2026-06-10-x', winner: 'synthesize-brief',
    pareto: ['synthesize-brief', 'synthesize-best-of-n'], dominated: ['synthesize-reflect'],
    frozen_at: '2026-06-10',
  })
  expect('contract_id' in r).toBe(true)
  if ('contract_id' in r) expect(r.winner).toBe('synthesize-brief')
})

test('parseWinnerRecord: a frontier record whose winner is off its own pareto throws', () => {
  expect(() => parseWinnerRecord({
    contract_id: 'synthesis', run_id: 'x', winner: 'ghost',
    pareto: ['synthesize-brief'], frozen_at: '2026-06-10',
  })).toThrow(/pareto/)
})

test('every committed winner.json parses through parseWinnerRecord', () => {
  const ROOT = join(__dirname, '..', '..')
  const files: string[] = []
  for (const base of ['src/skills', 'src/compositions']) {
    const dir = join(ROOT, base)
    if (!existsSync(dir)) continue
    for (const id of readdirSync(dir).sort()) {
      const p = join(dir, id, 'winner.json')
      if (existsSync(p)) files.push(p)
    }
  }
  expect(files.length).toBeGreaterThan(0)
  for (const p of files) {
    expect(() => parseWinnerRecord(JSON.parse(readFileSync(p, 'utf8'))), p).not.toThrow()
  }
})

test('readSkillWinner: missing file -> undefined; malformed -> error naming the path; frontier shape -> error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'grade-'))
  try {
    expect(readSkillWinner(join(dir, 'winner.json'))).toBeUndefined()

    const ok = join(dir, 'ok.json')
    writeFileSync(ok, JSON.stringify(valid))
    expect(readSkillWinner(ok)?.grade).toBe('calibrated')

    const bad = join(dir, 'bad.json')
    writeFileSync(bad, JSON.stringify({ variant: 'v1' }))   // missing required fields
    expect(() => readSkillWinner(bad)).toThrow(new RegExp(bad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))

    const frontier = join(dir, 'frontier.json')
    writeFileSync(frontier, JSON.stringify({
      contract_id: 'c', run_id: 'r', winner: 'w', pareto: ['w'], frozen_at: '2026-06-10',
    }))
    expect(() => readSkillWinner(frontier)).toThrow(/frontier/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('v2 record with outcome inconclusive_saturated accepts both new (saturated) and legacy (rejected) grades', () => {
  const mk = (grade: string) => ({
    variant: 'v1', run_id: 'r', score: 0.9, stdev: 0.1, frozen_at: '2026-06-11',
    reference_model: 'claude-haiku-4-5', discrimination: 0.1, verdict_schema: 2 as const,
    outcome: 'inconclusive_saturated', grade,
    ci: { lo: 0, hi: 0, halfWidth: 0 }, n_final: 0,
  })
  expect(() => winnerRecordSchema.parse(mk('saturated'))).not.toThrow()
  expect(() => winnerRecordSchema.parse(mk('rejected'))).not.toThrow()   // pre-hardening-3 records
  expect(() => winnerRecordSchema.parse(mk('calibrated'))).toThrow()
})

test('admissionWarnings: v1 calibrated winner -> warning; v2 calibrated -> none', () => {
  const steps = [{ skillId: 'old' }, { skillId: 'new' }]
  const winners = {
    old: { grade: 'calibrated' as const },                       // no verdict_schema => v1
    new: { grade: 'calibrated' as const, verdict_schema: 2 as const },
  }
  const w = admissionWarnings(steps, winners)
  expect(w).toHaveLength(1)
  expect(w[0]).toContain('old')
  expect(w[0]).toContain('v1')
})

test('winner record accepts an optional judge_model', () => {
  const rec = winnerRecordSchema.parse({
    variant: 'v1', run_id: 'r', score: 0.8, stdev: 0.1, frozen_at: '2026-06-11',
    judge_model: 'claude-sonnet-4-6',
  })
  expect(rec.judge_model).toBe('claude-sonnet-4-6')
})
