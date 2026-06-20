/// <reference path="./workflow-globals.d.ts" />
// Generic Layer-1 ADAPTIVE sweep. Inputs via `args`:
//   { skill_id, output_schema, model?, variants:[{id,prompt}], cases:[{id,input,assertions_path}],
//     run_dir, repo_dir, epsilon?, seed_batch?, n_max?, variance_ceiling?, bootstrap?:{B?,seed?,alpha?} }
// Runs seed batches until the precision-width rule decides (WINNER/TIE/INCONCLUSIVE_SATURATED/
// UNDERPOWERED) or the Workflow budget / n_max is exhausted. Emitted to patterns/eval-sweep.js.

export const meta = {
  name: 'eval-sweep',
  description: 'Adaptive Layer-1 sweep: budget-driven seed rounds, precision-width verdict.',
  phases: [{ title: 'Execute' }, { title: 'Score' }, { title: 'Decide' }],
}

// @@INLINE_AGGREGATE@@
// @@INLINE_SEQUENTIAL@@
// @@INLINE_SATURATION@@
// @@INLINE_MERGE@@
// @@INLINE_VERDICT@@

const A = typeof args === 'string' ? JSON.parse(args) : args
const { skill_id, output_schema, variants, cases, run_dir, variance_ceiling } = A
const epsilon = A.epsilon ?? 0.05
const seedBatch = A.seed_batch ?? 5
const nMax = A.n_max ?? 50
if (!(seedBatch >= 1)) throw new Error(`eval-sweep: seed_batch must be >= 1 (got ${JSON.stringify(A.seed_batch)})`)
if (!(nMax >= 1)) throw new Error(`eval-sweep: n_max must be >= 1 (got ${JSON.stringify(A.n_max)})`)
const boot = A.bootstrap ?? { B: 2000, seed: 12345, alpha: 0.05 }
const tuplesPerRound = variants.length * cases.length * seedBatch
// Baseline of the shared token pool so spentThisRun measures only what THIS sweep consumes.
const spent0 = budget.total != null ? budget.spent() : 0

async function runTuple(v: any, c: any, k: number) {
  // Blinded tuple dir (hardening-3): salted hash, so the scoring/judging agent cannot tell which
  // variant it is grading from the path. The (variant,case,seed)->dir mapping survives in the
  // returned rows for the reconcile gate.
  const dir = `${run_dir}/tuples/t${fnv1a(`${A.blind_salt ?? ''}|${v.id}|${c.id}|${k}`)}`
  const prompt = `${v.prompt}\n\n## Working directory\nWrite all artifacts to: ${dir}\n` +
    `## Input\n${JSON.stringify(c.input, null, 2)}`
  const output = await agent(prompt, { label: `exec:${v.id}/${c.id}#${k}`, phase: 'Execute', schema: output_schema, ...(A.model ? { model: A.model } : {}) })
  if (output == null) return null
  const scorerPrompt =
    `Run: node ${A.repo_dir}/skill-eval-framework/dist/scorer/cli.js ${dir} ${c.assertions_path}\n` +
    `Report the JSON it prints verbatim as field "scorer". Then for each llm_judge in judge_deferred, ` +
    `evaluate the artifact at its path against its rubric and return {score, pass} in "judged" (one per ` +
    `judge): score is the rubric's continuous 0-1 score, pass its boolean. The sweep prefers the ` +
    `continuous score (lower variance than binary pass), so report it honestly, not just 0 or 1. ` +
    `Finally, write the exact same judged array as JSON to ${dir}/judge.json ([] when no judges were deferred).`
  const graded = await agent(scorerPrompt, {
    label: `score:${v.id}/${c.id}#${k}`, phase: 'Score',
    ...(A.judge_model ? { model: A.judge_model } : {}),
    schema: { type: 'object', required: ['scorer'], additionalProperties: true,
      properties: { scorer: { type: 'object' }, judged: { type: 'array', items: { type: 'object' } } } },
  })
  if (graded == null) return null
  const s = graded.scorer ?? {}
  const judged = graded.judged ?? []
  // judge guard: throws if deferred judges were not all resolved.
  const score = mergeTupleScore(
    { score: s.score ?? null, pendingJudges: !!s.pending_judges, judgeCount: (s.judge_deferred ?? []).length },
    judged,
  )
  // dir + assertions_path are provenance for the post-run reconcile gate (recompute-from-disk).
  return { variant: v.id, case: c.id, seed: k, score, dir, assertions_path: c.assertions_path }
}

const rows: any[] = []
const variantIds = variants.map((v: any) => v.id)
let round = 0, k0 = 0, decision: any = null
while (true) {
  phase('Execute')
  const batch: Array<() => Promise<any>> = []
  for (const v of variants) for (const c of cases) for (let k = k0; k < k0 + seedBatch; k++) {
    batch.push(() => runTuple(v, c, k))
  }
  const got = await parallel(batch)
  for (const r of got) if (r) rows.push(r)
  round++; k0 += seedBatch

  phase('Decide')
  // Saturation is checked every round (round++ above guarantees rows from at least one batch).
  const sat = saturationVerdict(perCaseInfo(rows)).saturated
  const budgetExhausted = nextRoundOverBudget({
    total: budget.total, remaining: budget.remaining(),
    spentThisRun: budget.total != null ? budget.spent() - spent0 : 0,
    tuplesAttempted: round * tuplesPerRound, tuplesPerRound,
  })
  const nMaxReached = k0 >= nMax
  decision = decide({ rows, variantIds, epsilon, budgetExhausted, nMaxReached, saturated: sat, bootstrap: boot, looks: Math.ceil(nMax / seedBatch) })
  // A degenerate CI (zero overlapping pairs) has NaN bounds — report nPairs instead of NaN.
  const dci = decision.ci
  const ciTxt = dci == null ? ''
    : Number.isFinite(dci.lo) ? ` ci=[${dci.lo.toFixed(3)},${dci.hi.toFixed(3)}] nPairs=${dci.nPairs}`
    : ` ci=degenerate (nPairs=${dci.nPairs})`
  log(`round ${round}: n=${k0}/var·case outcome=${decision.outcome}${ciTxt}`)
  if (decision.outcome !== 'continue') break
}

const lb = buildLeaderboard(rows, variantIds, cases.length * k0)
// n_final = the WINNER's own surviving scored rows — the evidence count behind the record.
// (rows.length sums across all k variants, overstating evidence ~k×.) n_total keeps the
// whole-sweep row count for budget/report accounting.
const nTotal = rows.length
const nFinal = decision.top ? rows.filter((r: any) => r.variant === decision.top).length : 0
// Degenerate/absent CI (no comparison, or zero overlapping pairs) -> honest zeros with nPairs 0.
const dci = decision.ci
const ci = dci && Number.isFinite(dci.lo)
  ? { lo: dci.lo, hi: dci.hi, halfWidth: dci.halfWidth, nPairs: dci.nPairs }
  : { lo: 0, hi: 0, halfWidth: 0, nPairs: 0 }
// Single source: the record's variant is decision.top; its score/stdev are that variant's stats
// (lb[0] can disagree with decision.top only by tie-order, so never mix the two).
const topRow = decision.top ? lb.find((l: any) => l.variant === decision.top) : null
const record = topRow ? verdictRecord({
  variant: decision.top, run_id: A.run_id ?? run_dir.split('/').pop(),
  score: topRow.mean, stdev: topRow.stdev, frozen_at: A.frozen_at ?? '',
  reference_model: A.model ?? 'unknown', judge_model: A.judge_model ?? 'session-default',
  discrimination: discrimination(lb), n_final: nFinal,
  ci, outcome: decision.outcome,
}) : null

return {
  skill_id, leaderboard: lb, rows, outcome: decision.outcome, ci,
  perCaseInfo: perCaseInfo(rows), n_final: nFinal, n_total: nTotal,
  winner: record, grade: record?.grade ?? 'rejected', discrimination: discrimination(lb),
  verdict_schema: 2,
}
