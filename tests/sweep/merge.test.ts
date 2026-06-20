import { test, expect } from 'vitest'
import { mergeTupleScore } from '../../src/sweep/merge'

test('deterministic only (no judges): returns the deterministic score', () => {
  expect(mergeTupleScore({ score: 0.5, pendingJudges: false, judgeCount: 0 }, [])).toBeCloseTo(0.5, 5)
})

test('judge-only pending: returns the judge pass-rate', () => {
  const r = mergeTupleScore({ score: null, pendingJudges: true, judgeCount: 2 },
    [{ pass: true }, { pass: false }])
  expect(r).toBeCloseTo(0.5, 5)
})

test('both present: averages deterministic and judge pass-rate', () => {
  const r = mergeTupleScore({ score: 1, pendingJudges: true, judgeCount: 1 }, [{ pass: false }])
  expect(r).toBeCloseTo(0.5, 5)   // (1 + 0) / 2
})

test('continuous score: averages the judge score (not binarized pass)', () => {
  // borderline output: score 0.6 stays 0.6 instead of flipping to pass=1; (1 + 0.6)/2 = 0.8
  const r = mergeTupleScore({ score: 1, pendingJudges: true, judgeCount: 1 }, [{ pass: true, score: 0.6 }])
  expect(r).toBeCloseTo(0.8, 5)
})

test('continuous score: clamps out-of-range and averages multiple judges', () => {
  const r = mergeTupleScore({ score: null, pendingJudges: true, judgeCount: 2 },
    [{ pass: true, score: 1.4 }, { pass: false, score: 0.2 }])
  expect(r).toBeCloseTo(0.6, 5)   // clamp(1.4)=1, 0.2 -> mean 0.6
})

test('falls back to binary pass when score is absent or non-finite', () => {
  expect(mergeTupleScore({ score: null, pendingJudges: true, judgeCount: 1 }, [{ pass: false }]))
    .toBeCloseTo(0, 5)
  expect(mergeTupleScore({ score: null, pendingJudges: true, judgeCount: 1 }, [{ pass: true, score: NaN }]))
    .toBeCloseTo(1, 5)
})

test('guard: deferred judges not fully resolved -> throws', () => {
  expect(() => mergeTupleScore({ score: 1, pendingJudges: true, judgeCount: 2 }, [{ pass: true }]))
    .toThrow(/2 judges deferred but 1 resolved/)
})

test('guard: no score at all (null deterministic + zero judges) -> throws', () => {
  expect(() => mergeTupleScore({ score: null, pendingJudges: false, judgeCount: 0 }, []))
    .toThrow(/no score/)
})

// --- T2: validate agent-supplied inputs ---

test('det.score that is a string -> throws (not silently NaN)', () => {
  expect(() => mergeTupleScore({ score: '0.8' as any, pendingJudges: false, judgeCount: 0 }, []))
    .toThrow(/finite number/)
})

test('det.score that is non-finite -> throws', () => {
  expect(() => mergeTupleScore({ score: NaN, pendingJudges: false, judgeCount: 0 }, []))
    .toThrow(/finite number/)
  expect(() => mergeTupleScore({ score: Infinity, pendingJudges: false, judgeCount: 0 }, []))
    .toThrow(/finite number/)
})

test('det.score is clamped to [0,1]', () => {
  expect(mergeTupleScore({ score: 1.4, pendingJudges: false, judgeCount: 0 }, [])).toBeCloseTo(1, 5)
  expect(mergeTupleScore({ score: -0.2, pendingJudges: false, judgeCount: 0 }, [])).toBeCloseTo(0, 5)
})

test('malformed judge object (no finite score, no boolean pass) -> throws', () => {
  expect(() => mergeTupleScore({ score: null, pendingJudges: true, judgeCount: 1 }, [{} as any]))
    .toThrow(/judge/)
  expect(() => mergeTupleScore({ score: null, pendingJudges: true, judgeCount: 1 }, [{ pass: 'yes' } as any]))
    .toThrow(/judge/)
})

test('pendingJudges with zero deferred and zero resolved judges -> throws', () => {
  expect(() => mergeTupleScore({ score: 0.5, pendingJudges: true, judgeCount: 0 }, []))
    .toThrow(/pendingJudges/)
})
