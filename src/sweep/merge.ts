// Pure, import-free (inlined into the sweep sandbox). Merges a tuple's deterministic score with its
// resolved llm_judge results, and guards that every deferred judge was actually evaluated — without
// this guard, an unresolved judge would silently leave a deterministic-only (or fabricated) score.
export interface DetPart { score: number | null; pendingJudges: boolean; judgeCount: number }
// A judge returns a continuous rubric `score` in [0,1] (G-Eval style) plus a `pass`. Prefer the
// continuous score — it smooths borderline outputs (a 0.6 stays 0.6) instead of flipping 0↔1 across
// seeds, which is what left judged sweeps underpowered (see reflect-revise). `pass` is the fallback
// for callers that only report a boolean.
export interface JudgeVerdict { pass: boolean; score?: number }

// One judge's contribution in [0,1]: its continuous score when present and finite, else binary
// pass. A judge object carrying neither (agent returned malformed JSON) must throw — scoring it
// as 0 would silently drag the tuple down.
function judgeValue(j: JudgeVerdict): number {
  if (typeof j.score === 'number' && Number.isFinite(j.score)) {
    return Math.max(0, Math.min(1, j.score))
  }
  if (typeof j.pass === 'boolean') return j.pass ? 1 : 0
  throw new Error(`malformed judge verdict: needs a finite score or boolean pass, got ${JSON.stringify(j)}`)
}

export function mergeTupleScore(det: DetPart, judged: JudgeVerdict[]): number {
  // pendingJudges set but nothing deferred and nothing resolved: the scorer says judges exist
  // yet none are accounted for — a fabricated or truncated scorer payload.
  if (det.pendingJudges && det.judgeCount === 0 && judged.length === 0) {
    throw new Error('judge guard: pendingJudges set but zero judges deferred and zero resolved')
  }
  if (det.judgeCount > 0 && judged.length < det.judgeCount) {
    throw new Error(`judge guard: ${det.judgeCount} judges deferred but ${judged.length} resolved`)
  }
  // det.score comes from agent-relayed JSON: anything non-null must be a finite number (a string
  // "0.8" would flow through the judge-less path as-is, or NaN-poison the judged path).
  let detScore: number | null = null
  if (det.score != null) {
    if (typeof det.score !== 'number' || !Number.isFinite(det.score)) {
      throw new Error(`deterministic score must be a finite number, got ${JSON.stringify(det.score)}`)
    }
    detScore = Math.max(0, Math.min(1, det.score))
  }
  const judgeScore = judged.length
    ? judged.reduce((a, j) => a + judgeValue(j), 0) / judged.length
    : null
  if (detScore == null) {
    if (judgeScore == null) throw new Error('no score: neither deterministic nor judge results')
    return judgeScore
  }
  return judgeScore == null ? detScore : (detScore + judgeScore) / 2
}
