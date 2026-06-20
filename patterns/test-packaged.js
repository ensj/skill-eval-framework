export const meta = {
    name: 'test-packaged',
    description: 'E2E-test packaged composition skills: follow the prose per case, score, check the bar.',
    phases: [{ title: 'Execute' }, { title: 'Score' }],
};
function judgeValue(j) {
    if (typeof j.score === 'number' && Number.isFinite(j.score)) {
        return Math.max(0, Math.min(1, j.score));
    }
    if (typeof j.pass === 'boolean')
        return j.pass ? 1 : 0;
    throw new Error(`malformed judge verdict: needs a finite score or boolean pass, got ${JSON.stringify(j)}`);
}
function mergeTupleScore(det, judged) {
    if (det.pendingJudges && det.judgeCount === 0 && judged.length === 0) {
        throw new Error('judge guard: pendingJudges set but zero judges deferred and zero resolved');
    }
    if (det.judgeCount > 0 && judged.length < det.judgeCount) {
        throw new Error(`judge guard: ${det.judgeCount} judges deferred but ${judged.length} resolved`);
    }
    let detScore = null;
    if (det.score != null) {
        if (typeof det.score !== 'number' || !Number.isFinite(det.score)) {
            throw new Error(`deterministic score must be a finite number, got ${JSON.stringify(det.score)}`);
        }
        detScore = Math.max(0, Math.min(1, det.score));
    }
    const judgeScore = judged.length
        ? judged.reduce((a, j) => a + judgeValue(j), 0) / judged.length
        : null;
    if (detScore == null) {
        if (judgeScore == null)
            throw new Error('no score: neither deterministic nor judge results');
        return judgeScore;
    }
    return judgeScore == null ? detScore : (detScore + judgeScore) / 2;
}

const A = typeof args === 'string' ? JSON.parse(args) : args;
const { name, procedure, rubric, bar, cases, seeds, run_dir, repo_dir } = A;
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const tuples = [];
for (const c of cases)
    for (let k = 0; k < seeds; k++) {
        tuples.push({ c, k, dir: `${run_dir}/${c.id}/${k}` });
    }
phase('Execute');
const scored = await pipeline(tuples, async (t) => {
    const prompt = `${procedure}\n\n## Working directory\nWrite all artifacts to: ${t.dir}\n` +
        `## Input\n${JSON.stringify(t.c.input, null, 2)}`;
    await agent(prompt, { label: `exec:${name}/${t.c.id}#${t.k}`, phase: 'Execute', ...(A.model ? { model: A.model } : {}) });
    return t;
}, async (e, t) => {
    const fail = (reason) => ({ case: t.c.id, seed: t.k, failure: reason });
    if (e == null)
        return fail('execute stage returned no result');
    const judgeNote = rubric
        ? ` Then for each llm_judge in judge_deferred, evaluate the artifact at its path against this rubric ` +
            `and return {id, pass, score} in "judged" (one per judge): score is the rubric's continuous 0-1 ` +
            `score, pass its boolean. Prefer the continuous score — report it honestly, not just 0 or 1. ` +
            `Rubric: ${rubric}`
        : ` There is no rubric; return an empty "judged" array.`;
    const scorerPrompt = `Run: node ${repo_dir}/skill-eval-framework/dist/scorer/cli.js ${e.dir} ${e.c.assertions_path}\n` +
        `Report the JSON it prints verbatim as field "scorer".` + judgeNote;
    const graded = await agent(scorerPrompt, {
        label: `score:${name}/${e.c.id}#${e.k}`, phase: 'Score',
        schema: {
            type: 'object', required: ['scorer'], additionalProperties: true,
            properties: { scorer: { type: 'object' }, judged: { type: 'array', items: { type: 'object' } } },
        },
    });
    const s = graded?.scorer;
    if (s == null || typeof s !== 'object')
        return fail('scorer output missing');
    if (s.error != null)
        return fail(`scorer error: ${s.error}`);
    if (!Array.isArray(s.deterministic))
        return fail('scorer output missing deterministic results');
    let quality;
    try {
        quality = mergeTupleScore({ score: s.score ?? null, pendingJudges: !!s.pending_judges, judgeCount: (s.judge_deferred ?? []).length }, graded.judged ?? []);
    }
    catch (err) {
        return fail(String((err && err.message) || err));
    }
    const deterministic_pass = s.deterministic.every((r) => r.pass);
    const pass = deterministic_pass && (bar.value == null ? true : quality >= bar.value);
    return { case: e.c.id, seed: e.k, quality, pass };
});
phase('Score');
const results = scored.filter(Boolean);
const rows = results.filter((r) => r.failure == null);
const failures = results.filter((r) => r.failure != null).map((r) => ({ case: r.case, seed: r.seed, reason: r.failure }));
const failed = tuples.length - rows.length;
const passed = rows.filter((r) => r.pass).length;
const skill_pass = failed === 0 && rows.length > 0 && rows.every((r) => r.pass);
const mean_quality = avg(rows.map((r) => r.quality));
log(`${name}: ${passed}/${rows.length} case-runs passed, ${failed} failed to score; mean quality ${mean_quality.toFixed(3)}; bar ${bar.value == null ? 'none' : bar.value}`);
return { name, skill_pass, mean_quality, bar: bar.value, rows, failed, failures };
