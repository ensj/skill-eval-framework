/// <reference path="../sweep/workflow-globals.d.ts" />
// E2E-test packaged pure-prose composition skills. All inputs arrive via `args` from the
// test-packaged-skills controlling skill:
//   args = { name, procedure, rubric: string|null, bar: { value: number|null, ... },
//            cases: [{ id, input, assertions_path }], seeds, run_dir, repo_dir, model? }
// Emitted to patterns/test-packaged.js by the build, which inlines src/sweep/merge.ts at the
// marker below so tuples are scored with the SAME semantics as the sweep (mergeTupleScore):
// a null deterministic score (judge-only tuple) is never coerced to 0, continuous judge scores
// are preferred over binary pass, and the judge guard rejects unresolved judges.
// No module loading of any kind.

export const meta = {
  name: 'test-packaged',
  description: 'E2E-test packaged composition skills: follow the prose per case, score, check the bar.',
  phases: [{ title: 'Execute' }, { title: 'Score' }],
}

// @@INLINE_MERGE@@

const A = typeof args === 'string' ? JSON.parse(args) : args
const { name, procedure, rubric, bar, cases, seeds, run_dir, repo_dir } = A
// Local helper — no aggregate.ts globals are inlined into this pattern (unlike eval-sweep.js), so do not use the ambient `mean`.
const avg = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

const tuples: any[] = []
for (const c of cases) for (let k = 0; k < seeds; k++) {
  tuples.push({ c, k, dir: `${run_dir}/${c.id}/${k}` })
}

phase('Execute')
const scored = await pipeline(
  tuples,
  async (t: any) => {
    const prompt =
      `${procedure}\n\n## Working directory\nWrite all artifacts to: ${t.dir}\n` +
      `## Input\n${JSON.stringify(t.c.input, null, 2)}`
    await agent(prompt, { label: `exec:${name}/${t.c.id}#${t.k}`, phase: 'Execute', ...(A.model ? { model: A.model } : {}) })
    return t
  },
  async (e: any, t: any) => {
    // A tuple that cannot be executed or scored is a FAILURE — excluded from quality and counted
    // in the report — never a fabricated 0.
    const fail = (reason: string) => ({ case: t.c.id, seed: t.k, failure: reason })
    if (e == null) return fail('execute stage returned no result')
    const judgeNote = rubric
      ? ` Then for each llm_judge in judge_deferred, evaluate the artifact at its path against this rubric ` +
        `and return {id, pass, score} in "judged" (one per judge): score is the rubric's continuous 0-1 ` +
        `score, pass its boolean. Prefer the continuous score — report it honestly, not just 0 or 1. ` +
        `Rubric: ${rubric}`
      : ` There is no rubric; return an empty "judged" array.`
    const scorerPrompt =
      `Run: node ${repo_dir}/skill-eval-framework/dist/scorer/cli.js ${e.dir} ${e.c.assertions_path}\n` +
      `Report the JSON it prints verbatim as field "scorer".` + judgeNote
    const graded = await agent(scorerPrompt, {
      label: `score:${name}/${e.c.id}#${e.k}`, phase: 'Score',
      schema: {
        type: 'object', required: ['scorer'], additionalProperties: true,
        properties: { scorer: { type: 'object' }, judged: { type: 'array', items: { type: 'object' } } },
      },
    })
    const s = graded?.scorer
    if (s == null || typeof s !== 'object') return fail('scorer output missing')
    if (s.error != null) return fail(`scorer error: ${s.error}`)
    if (!Array.isArray(s.deterministic)) return fail('scorer output missing deterministic results')
    let quality: number
    try {
      quality = mergeTupleScore(
        { score: s.score ?? null, pendingJudges: !!s.pending_judges, judgeCount: (s.judge_deferred ?? []).length },
        graded.judged ?? [],
      )
    } catch (err: any) {
      return fail(String((err && err.message) || err))
    }
    const deterministic_pass = s.deterministic.every((r: any) => r.pass)
    const pass = deterministic_pass && (bar.value == null ? true : quality >= bar.value)
    return { case: e.c.id, seed: e.k, quality, pass }
  },
)

phase('Score')
const results = scored.filter(Boolean) as any[]
const rows = results.filter((r) => r.failure == null) as Array<{ case: string; seed: number; quality: number; pass: boolean }>
const failures = results.filter((r) => r.failure != null).map((r) => ({ case: r.case, seed: r.seed, reason: r.failure }))
// Tuples the pipeline dropped entirely (no result object at all) are failures too.
const failed = tuples.length - rows.length
const passed = rows.filter((r) => r.pass).length
// A gate cannot pass on tuples it could not score: any failure fails the skill.
const skill_pass = failed === 0 && rows.length > 0 && rows.every((r) => r.pass)
const mean_quality = avg(rows.map((r) => r.quality))
log(`${name}: ${passed}/${rows.length} case-runs passed, ${failed} failed to score; mean quality ${mean_quality.toFixed(3)}; bar ${bar.value == null ? 'none' : bar.value}`)
return { name, skill_pass, mean_quality, bar: bar.value, rows, failed, failures }
