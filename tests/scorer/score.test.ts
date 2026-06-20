import { test, expect, afterAll } from 'vitest'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scoreTuple } from '../../src/scorer/score'
import { writeScoreArtifact } from '../../src/scorer/cli-io'

const dir = mkdtempSync(join(tmpdir(), 'score-'))
writeFileSync(join(dir, 'out.json'), JSON.stringify({ analyst_type: 'hybrid' }))
writeFileSync(join(dir, 'assertions.yaml'),
  `- {type: jsonpath, path: out.json, query: $.analyst_type, equals: hybrid}\n` +
  `- {type: file_exists, path: out.json}\n` +
  `- {type: llm_judge, rubric: "is it good?", path: out.json}\n`)
writeFileSync(join(dir, 'bad.yaml'), `a: 1\n`)        // a YAML mapping, not a list
writeFileSync(join(dir, 'empty.yaml'), `[]\n`)        // an empty list
writeFileSync(join(dir, 'judge-only.yaml'),
  `- {type: llm_judge, rubric: "is it good?", path: out.json}\n`)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

test('weighted-mean over deterministic results; llm_judge is deferred not scored', () => {
  const r = scoreTuple(dir, join(dir, 'assertions.yaml'))
  expect(r.deterministic.length).toBe(2)
  expect(r.deterministic.every((d) => d.pass)).toBe(true)
  expect(r.score).toBeCloseTo(1.0, 5)
  expect(r.judge_deferred.length).toBe(1)
  expect(r.pending_judges).toBe(true)   // 2 deterministic + 1 deferred judge
})

test('non-list YAML throws', () => {
  expect(() => scoreTuple(dir, join(dir, 'bad.yaml'))).toThrow()
})

test('empty assertions list throws (malformed eval)', () => {
  expect(() => scoreTuple(dir, join(dir, 'empty.yaml'))).toThrow(/zero assertions/)
})

test('judge-only assertions: score is null and pending_judges is true (no vacuous pass)', () => {
  const r = scoreTuple(dir, join(dir, 'judge-only.yaml'))
  expect(r.score).toBeNull()
  expect(r.pending_judges).toBe(true)
  expect(r.judge_deferred.length).toBe(1)
  expect(r.deterministic).toEqual([])
})

test('brief_metrics contributes a continuous deterministic score, not binary pass/fail', () => {
  const d = mkdtempSync(join(tmpdir(), 'score-bm-'))
  // A brief missing 3 of 4 nuggets and 1 of 2 required urls — partial quality, must NOT be 1.0 or 0.
  writeFileSync(join(d, 'brief.json'), JSON.stringify({
    report_markdown: 'The Act entered into force on 1 August 2024.',
    citations: ['https://eur-lex.europa.eu/ai-act'],
    gaps: ['rest unverified'],
  }))
  writeFileSync(join(d, 'a.yaml'),
    `- type: brief_metrics\n` +
    `  path: brief.json\n` +
    `  pass_threshold: 0.9\n` +
    `  reference:\n` +
    `    allowed_urls: ["https://eur-lex.europa.eu/ai-act", "https://commission.europa.eu/ai-office"]\n` +
    `    required_urls: ["https://eur-lex.europa.eu/ai-act", "https://commission.europa.eu/ai-office"]\n` +
    `    supported_phrases: ["1 august 2024", "ai office", "code of practice", "global annual turnover"]\n` +
    `    forbidden_phrases: ["fully compliant"]\n`)
  const r = scoreTuple(d, join(d, 'a.yaml'))
  expect(r.deterministic[0]!.score).toBeDefined()
  expect(r.score).toBeGreaterThan(0)
  expect(r.score).toBeLessThan(1)            // continuous, not a binary 1.0
  expect(r.deterministic[0]!.pass).toBe(false) // blend < 0.9 threshold
  rmSync(d, { recursive: true, force: true })
})

test("a typo'd assertion type throws instead of scoring 0", () => {
  writeFileSync(join(dir, 'typo.yaml'), `- {type: regx, path: out.json, pattern: hybrid}\n`)
  expect(() => scoreTuple(dir, join(dir, 'typo.yaml'))).toThrow(/unknown assertion type 'regx'/)
})

test('writeScoreArtifact persists the TupleScore as score.json in the tuple dir', () => {
  const dir = mkdtempSync(join(tmpdir(), 'score-artifact-'))
  const ts = { score: 1, pending_judges: false, deterministic: [], judge_deferred: [] }
  writeScoreArtifact(dir, ts as any)
  expect(JSON.parse(readFileSync(join(dir, 'score.json'), 'utf8')).score).toBe(1)
})

test('all-zero deterministic weights throw instead of scoring 0', () => {
  writeFileSync(join(dir, 'zero-weight.yaml'),
    `- {type: file_exists, path: out.json, weight: 0}\n` +
    `- {type: jsonpath, path: out.json, query: $.analyst_type, equals: hybrid, weight: 0}\n`)
  expect(() => scoreTuple(dir, join(dir, 'zero-weight.yaml'))).toThrow(/all-zero/)
})
