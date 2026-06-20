/// <reference path="../sweep/workflow-globals.d.ts" />
// E2E-test a packaged skill as DISPATCH: one subagent per step, each on its per-step model, with
// self-assembly (the step reads the inputs its prompt declares from a labelled scope). Tests the
// portable prose the way it ships. Inputs via args from the test-packaged-skills controller:
//   args = { name, steps:[{index,alias,isFanout,model,dependsOn,prompt}], rubric:string|null,
//            bar:{value:number|null,...}, cases:[{id,input,assertions_path}], seeds, run_dir, repo_dir }
// Emitted to patterns/test-packaged-dispatch.js (merge.ts inlined at the marker, meta-first).

export const meta = {
  name: 'test-packaged-dispatch',
  description: 'E2E-test packaged skills as dispatch: one subagent per step on its model, scored.',
  phases: [{ title: 'Execute' }, { title: 'Score' }],
}

// @@INLINE_MERGE@@

const A = typeof args === 'string' ? JSON.parse(args) : args
const { name, rubric, bar, cases, seeds, run_dir, repo_dir } = A
const avg = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

// Run every step of one (case,seed) tuple as a dispatch chain. Returns true if all steps produced
// output; the final step's artifact is left in `dir` for the scorer. Each step subagent is given its
// model + the labelled scope and self-selects the inputs its prompt names.
async function runChain(c: any, k: number, dir: string): Promise<boolean> {
  const scope: any = { ctx: c.input }
  for (const step of A.steps) {
    if (step.isFanout) {
      // Faithful self-assembly: an "expand" subagent reads the scope + this step's instructions and
      // returns the per-item input array (each element shaped as the step's prompt expects a single
      // item). Then one isolated subagent per item — canonical dispatch fan-out.
      const expand = await agent(
        `You are preparing a FAN-OUT step ("${step.alias}") of the pipeline "${name}". Read the step ` +
        `instructions and the accumulated scope, then return the JSON array of per-item inputs this ` +
        `step will be run on — one element per item it should process, each shaped exactly as the step ` +
        `instructions describe a single input. Return {"items": [...]}.\n\n## Step instructions\n${step.prompt}` +
        `\n\n## Scope (ctx = original input; prior step outputs by name)\n${JSON.stringify(scope, null, 2)}`,
        { label: `expand:${name}/${c.id}#${k}/${step.alias}`, phase: 'Execute',
          ...(step.model ? { model: step.model } : {}),
          schema: { type: 'object', required: ['items'], additionalProperties: true,
            properties: { items: { type: 'array' } } } },
      )
      const items: any[] = expand && Array.isArray(expand.items) ? expand.items : []
      const outs = await parallel(items.map((it: any, idx: number) => () =>
        agent(
          `${step.prompt}\n\n## Available inputs\nYou are running fan-out item ${idx + 1} of ${items.length} ` +
          `of step "${step.alias}" in pipeline "${name}". Process this single item:\n${JSON.stringify(it, null, 2)}\n` +
          `Shared inputs (read the original question/date etc. from here if your instructions need them):\n` +
          `${JSON.stringify(scope.ctx, null, 2)}\n## Working directory\nWrite all artifacts to: ${dir}\n`,
          { label: `exec:${name}/${c.id}#${k}/${step.alias}[${idx}]`, phase: 'Execute',
            ...(step.model ? { model: step.model } : {}) },
        )))
      if (outs.some((o: any) => o == null)) return false
      scope[step.alias] = outs
    } else {
      const prompt =
        `${step.prompt}\n\n## Available inputs\n` +
        `You are running ONE step ("${step.alias}") of a pipeline named "${name}". Use only the inputs ` +
        `this step needs, as named in the step instructions above. The accumulated scope follows: the ` +
        `original input is under \`ctx\`; each prior step's output is under its own name.\n` +
        `${JSON.stringify(scope, null, 2)}\n` +
        `## Working directory\nWrite all artifacts to: ${dir}\n`
      const out = await agent(prompt, {
        label: `exec:${name}/${c.id}#${k}/${step.alias}`, phase: 'Execute',
        ...(step.model ? { model: step.model } : {}),
      })
      if (out == null) return false
      scope[step.alias] = out
    }
  }
  return true
}

const tuples: any[] = []
for (const c of cases) for (let k = 0; k < seeds; k++) tuples.push({ c, k, dir: `${run_dir}/${c.id}/${k}` })

phase('Execute')
const scored = await pipeline(
  tuples,
  async (t: any) => ({ t, ok: await runChain(t.c, t.k, t.dir) }),
  async (e: any, t: any) => {
    const fail = (reason: string) => ({ case: t.c.id, seed: t.k, failure: reason })
    if (!e || !e.ok) return fail('a step produced no output')
    const judgeNote = rubric
      ? ` Then for each llm_judge in judge_deferred, evaluate the artifact at its path against this ` +
        `rubric and return {id, pass, score} in "judged" (one per judge): score is the rubric's ` +
        `continuous 0-1 score, pass its boolean. Prefer the continuous score. Rubric: ${rubric}`
      : ` There is no rubric; return an empty "judged" array.`
    const scorerPrompt =
      `Run: node ${repo_dir}/skill-eval-framework/dist/scorer/cli.js ${t.dir} ${t.c.assertions_path}\n` +
      `Report the JSON it prints verbatim as field "scorer".` + judgeNote
    const graded = await agent(scorerPrompt, {
      label: `score:${name}/${t.c.id}#${t.k}`, phase: 'Score',
      schema: { type: 'object', required: ['scorer'], additionalProperties: true,
        properties: { scorer: { type: 'object' }, judged: { type: 'array', items: { type: 'object' } } } },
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
    } catch (err: any) { return fail(String((err && err.message) || err)) }
    const deterministic_pass = s.deterministic.every((r: any) => r.pass)
    const pass = deterministic_pass && (bar.value == null ? true : quality >= bar.value)
    return { case: t.c.id, seed: t.k, quality, pass }
  },
)

phase('Score')
const results = scored.filter(Boolean) as any[]
const rows = results.filter((r) => r.failure == null) as Array<{ case: string; seed: number; quality: number; pass: boolean }>
const failures = results.filter((r) => r.failure != null).map((r) => ({ case: r.case, seed: r.seed, reason: r.failure }))
const failed = tuples.length - rows.length
const passed = rows.filter((r) => r.pass).length
const skill_pass = failed === 0 && rows.length > 0 && rows.every((r) => r.pass)
const mean_quality = avg(rows.map((r) => r.quality))
log(`${name} (dispatch): ${passed}/${rows.length} passed, ${failed} failed; mean quality ${mean_quality.toFixed(3)}; bar ${bar.value == null ? 'none' : bar.value}`)
return { name, mode: 'dispatch', skill_pass, mean_quality, bar: bar.value, rows, failed, failures }
