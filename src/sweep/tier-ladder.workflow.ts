/// <reference path="./workflow-globals.d.ts" />
// Tier-equivalence ladder. Inputs via `args`:
//   { skill_id, variant, output_schema, prompt, cases:[{id,input,assertions_path}], run_dir, repo_dir,
//     tiers?:[cheap..top], epsilon?, seed_batch?, n_max?, bootstrap?, frozen_at? }
// Certifies the cheapest tier that ties the top tier on a non-saturated eval. Emitted to patterns/tier-ladder.js.

export const meta = {
  name: 'tier-ladder',
  description: 'Per-atom tier-equivalence: cheapest model tier that ties the top tier (saturation-guarded).',
  phases: [{ title: 'Execute' }, { title: 'Score' }, { title: 'Decide' }],
}

// @@INLINE_AGGREGATE@@
// @@INLINE_SEQUENTIAL@@
// @@INLINE_SATURATION@@
// @@INLINE_MERGE@@
// @@INLINE_TIER_LADDER@@

const A = typeof args === 'string' ? JSON.parse(args) : args
const { skill_id, output_schema, prompt, cases, run_dir } = A
const tiers = A.tiers ?? ['haiku', 'sonnet', 'opus']
const topTier = tiers[tiers.length - 1]
const cheaperTiers = tiers.slice(0, -1)            // cheapest-first
const epsilon = A.epsilon ?? 0.05
const seedBatch = A.seed_batch ?? 3
const nMax = A.n_max ?? 30
if (!(seedBatch >= 1)) throw new Error(`tier-ladder: seed_batch must be >= 1 (got ${JSON.stringify(A.seed_batch)})`)
if (!(nMax >= 1)) throw new Error(`tier-ladder: n_max must be >= 1 (got ${JSON.stringify(A.n_max)})`)
const boot = A.bootstrap ?? { B: 2000, seed: 12345, alpha: 0.05 }
const tuplesPerRound = tiers.length * cases.length * seedBatch
const spent0 = budget.total != null ? budget.spent() : 0

async function runTuple(tier: string, c: any, k: number) {
  // Blinded tuple dir (hardening-3): salted hash, so the scoring/judging agent cannot tell which
  // tier it is grading from the path. The (tier,case,seed)->dir mapping survives in the returned
  // rows for the reconcile gate.
  const dir = `${run_dir}/tuples/t${fnv1a(`${A.blind_salt ?? ''}|${tier}|${c.id}|${k}`)}`
  const p = `${prompt}\n\n## Working directory\nWrite all artifacts to: ${dir}\n## Input\n${JSON.stringify(c.input, null, 2)}`
  const output = await agent(p, { label: `exec:${tier}/${c.id}#${k}`, phase: 'Execute', schema: output_schema, model: tier })
  if (output == null) return null
  const scorerPrompt =
    `Run: node ${A.repo_dir}/skill-eval-framework/dist/scorer/cli.js ${dir} ${c.assertions_path}\n` +
    `Report the JSON it prints verbatim as field "scorer". For each llm_judge in judge_deferred, ` +
    `evaluate the artifact and return {score, pass} in "judged" (continuous 0-1 score preferred). ` +
    `Finally, write the exact same judged array as JSON to ${dir}/judge.json ([] when no judges were deferred).`
  const graded = await agent(scorerPrompt, {
    label: `score:${tier}/${c.id}#${k}`, phase: 'Score',
    ...(A.judge_model ? { model: A.judge_model } : {}),
    schema: { type: 'object', required: ['scorer'], additionalProperties: true,
      properties: { scorer: { type: 'object' }, judged: { type: 'array', items: { type: 'object' } } } },
  })
  if (graded == null) return null
  const s = graded.scorer ?? {}
  const score = mergeTupleScore(
    { score: s.score ?? null, pendingJudges: !!s.pending_judges, judgeCount: (s.judge_deferred ?? []).length },
    graded.judged ?? [],
  )
  // variant = tier, so decide pairs by (case,seed) across tiers.
  // dir + assertions_path are provenance for the post-run reconcile gate (recompute-from-disk).
  return { variant: tier, case: c.id, seed: k, score, dir, assertions_path: c.assertions_path }
}

async function runBatch(tier: string, k0: number) {
  const batch = []
  for (const c of cases) for (let k = k0; k < k0 + seedBatch; k++) batch.push(() => runTuple(tier, c, k))
  return (await parallel(batch)).filter((r) => r != null)
}

const rows: any[] = []
let round = 0, k0 = 0, result: any = null, decisions: Record<string, any> = {}
while (true) {
  // 1) Top tier first — its saturation gates everything.
  phase('Execute')
  for (const r of await runBatch(topTier, k0)) rows.push(r)
  phase('Decide')
  const topRows = rows.filter((r) => r.variant === topTier)
  if (saturationVerdict(perCaseInfo(topRows)).saturated) {
    result = { status: 'uncertified_saturated', certifiedTier: topTier }
    log(`round ${round + 1}: top tier saturated -> uncertified_saturated`)
    break
  }
  // 2) Cheaper tiers at the same seed indices (paired by case,seed).
  phase('Execute')
  for (const t of cheaperTiers) for (const r of await runBatch(t, k0)) rows.push(r)
  round++; k0 += seedBatch

  phase('Decide')
  const budgetExhausted = nextRoundOverBudget({
    total: budget.total, remaining: budget.remaining(),
    spentThisRun: budget.total != null ? budget.spent() - spent0 : 0,
    tuplesAttempted: round * tuplesPerRound, tuplesPerRound,
  })
  const nMaxReached = k0 >= nMax
  const verdictByTier: Record<string, string> = {}
  decisions = {}
  for (const t of cheaperTiers) {
    const d = decide({ rows, variantIds: [topTier, t], epsilon, budgetExhausted, nMaxReached, saturated: false, bootstrap: boot, comparisons: cheaperTiers.length, looks: Math.ceil(nMax / seedBatch) })
    decisions[t] = d
    verdictByTier[t] = tierVerdict(d.outcome, d.top, t, topTier)
  }
  const sel = selectTier(cheaperTiers, false, verdictByTier, topTier)
  log(`round ${round}: n=${k0} status=${sel.status}${sel.certifiedTier ? ' @' + sel.certifiedTier : ''}`)
  if (sel.status !== 'continue') { result = sel; break }
  if (budgetExhausted || nMaxReached) { result = { status: 'top_only', certifiedTier: topTier }; break }
}

function tierMean(t: string) {
  const xs = rows.filter((r) => r.variant === t).map((r) => r.score)
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
}
const perTier = tiers.map((t: string) => {
  const d = decisions[t]
  // Degenerate CI (zero overlapping pairs) has NaN bounds — report honest zeros with nPairs 0
  // instead of NaN (which would serialize to null and break the tier-profile schema).
  const ok = d && d.ci && Number.isFinite(d.ci.lo)
  return {
    tier: t, mean: tierMean(t), n: rows.filter((r) => r.variant === t).length,
    ci_vs_top: ok ? { lo: d.ci.lo, hi: d.ci.hi, nPairs: d.ci.nPairs } : { lo: 0, hi: 0, nPairs: 0 },
    outcome: d ? d.outcome : 'tie',   // top tier (no self-comparison) is the reference -> 'tie'
  }
})

return {
  skillId: skill_id, variant: A.variant ?? '', top_tier: topTier,
  status: result.status, certified_tier: result.certifiedTier,
  // n_final = surviving scored rows (failed tuples don't count), not cases×k0.
  // rows carry per-tuple provenance (dir, assertions_path) for the reconcile gate.
  perTier, rows, n_final: rows.length, frozen_at: A.frozen_at ?? '',
}
