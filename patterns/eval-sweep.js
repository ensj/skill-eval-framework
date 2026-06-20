export const meta = {
    name: 'eval-sweep',
    description: 'Adaptive Layer-1 sweep: budget-driven seed rounds, precision-width verdict.',
    phases: [{ title: 'Execute' }, { title: 'Score' }, { title: 'Decide' }],
};
function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function stdev(xs) {
    if (xs.length < 2)
        return 0;
    const m = mean(xs);
    return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}
function buildLeaderboard(rows, variantIds, expected) {
    return variantIds.map((v) => {
        const vs = rows.filter((r) => r.variant === v).map((r) => r.score);
        return { variant: v, mean: mean(vs), stdev: stdev(vs), runs: vs.length, expected };
    }).sort((a, b) => b.mean - a.mean);
}
function selectWinner(lb, ceiling) {
    const eligible = lb.filter((l) => l.runs === l.expected && l.stdev <= ceiling);
    return eligible.length ? eligible.sort((a, b) => b.mean - a.mean || a.stdev - b.stdev)[0] : null;
}
function predictedMean(winnerMeans) { return winnerMeans.reduce((a, b) => a * b, 1); }
function deltaPredicted(measuredMean, winnerMeans) {
    return measuredMean - predictedMean(winnerMeans);
}
const DEFAULT_GRADE_THRESHOLDS = { dMin: 0.3, muCeiling: 0.85 };
function discrimination(lb) {
    if (lb.length === 0)
        return 0;
    return lb[0].mean - lb[lb.length - 1].mean;
}
function caseHasSpread(rows) {
    const byCase = new Map();
    for (const r of rows) {
        const a = byCase.get(r.case) ?? [];
        a.push(r.score);
        byCase.set(r.case, a);
    }
    for (const scores of byCase.values()) {
        if (stdev(scores) >= 0.05)
            return true;
    }
    return false;
}
function grade(lb, rows, t = DEFAULT_GRADE_THRESHOLDS) {
    const d = discrimination(lb);
    const winnerMean = lb.length ? lb[0].mean : 0;
    const reasons = [];
    const spread = caseHasSpread(rows);
    const discriminates = d >= t.dMin && spread;
    if (!discriminates) {
        if (d < t.dMin)
            reasons.push(`D=${d.toFixed(3)} < ${t.dMin} — variants do not separate`);
        if (!spread)
            reasons.push(`no case with per-case stdev >= 0.05 — ceiling/floor item`);
        return { grade: 'rejected', discrimination: d, winnerMean, reasons };
    }
    if (winnerMean > 0 && winnerMean <= t.muCeiling) {
        return { grade: 'calibrated', discrimination: d, winnerMean, reasons };
    }
    reasons.push(`winner mean ${winnerMean.toFixed(3)} not in (0, ${t.muCeiling}] — A/B-usable but not composition-calibrated`);
    return { grade: 'discriminating', discrimination: d, winnerMean, reasons };
}

function seqMean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function seededRng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function fnv1a(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}
function pairedDiffs(winnerRows, runnerRows) {
    const key = (r) => `${r.case}#${r.seed}`;
    const wMap = new Map();
    for (const r of winnerRows)
        wMap.set(key(r), r.score);
    const diffs = [];
    for (const r of runnerRows) {
        const w = wMap.get(key(r));
        if (w !== undefined)
            diffs.push(w - r.score);
    }
    return diffs;
}
function bootstrapMeans(diffs, opts = {}) {
    const B = opts.B ?? 2000, seed = opts.seed ?? 12345;
    if (B < 1)
        throw new Error(`bootstrapMeans: B must be >= 1 (got ${B})`);
    const rng = seededRng(seed);
    const means = [];
    for (let b = 0; b < B; b++) {
        let s = 0;
        for (let i = 0; i < diffs.length; i++)
            s += diffs[(rng() * diffs.length) | 0];
        means.push(s / diffs.length);
    }
    means.sort((x, y) => x - y);
    return means;
}
function ciFromMeans(means, meanDiff, nPairs, alpha) {
    const pick = (q) => means[Math.min(means.length - 1, Math.max(0, Math.floor(q * means.length)))];
    const lo = pick(alpha / 2), hi = pick(1 - alpha / 2);
    return { lo, hi, halfWidth: (hi - lo) / 2, meanDiff, nPairs };
}
function pairedBootstrap(winnerRows, runnerRows, opts = {}) {
    const diffs = pairedDiffs(winnerRows, runnerRows);
    if (diffs.length === 0)
        return { lo: NaN, hi: NaN, halfWidth: NaN, meanDiff: NaN, nPairs: 0 };
    return ciFromMeans(bootstrapMeans(diffs, opts), seqMean(diffs), diffs.length, opts.alpha ?? 0.05);
}
function decide(inp) {
    const eps = inp.epsilon ?? 0.05;
    const minPairs = inp.minPairs ?? 5;
    const ranked = inp.variantIds.map((v) => {
        const xs = inp.rows.filter((r) => r.variant === v).map((r) => r.score);
        return { v, mu: seqMean(xs), n: xs.length };
    }).filter((x) => x.n > 0).sort((a, b) => b.mu - a.mu);
    const top = ranked[0]?.v ?? null, runnerUp = ranked[1]?.v ?? null;
    if (inp.saturated)
        return { outcome: 'inconclusive_saturated', ci: null, top, runnerUp };
    if (!top || !runnerUp) {
        return { outcome: inp.budgetExhausted || inp.nMaxReached ? 'underpowered' : 'continue', ci: null, top, runnerUp };
    }
    const m = inp.comparisons ?? Math.max(1, inp.variantIds.length - 1);
    if (inp.comparisons !== undefined && (!Number.isInteger(inp.comparisons) || inp.comparisons < 1)) {
        throw new Error(`decide: comparisons must be a positive integer (got ${inp.comparisons})`);
    }
    const alpha = (inp.bootstrap?.alpha ?? 0.05) / Math.max(1, m);
    const looks = inp.looks ?? 1;
    if (inp.looks !== undefined && (!Number.isInteger(inp.looks) || inp.looks < 1)) {
        throw new Error(`decide: looks must be a positive integer (got ${inp.looks})`);
    }
    const alphaSig = alpha / Math.max(1, looks);
    const topRows = inp.rows.filter((r) => r.variant === top);
    const runnerRows = inp.rows.filter((r) => r.variant === runnerUp);
    const diffs = pairedDiffs(topRows, runnerRows);
    let ci;
    let sigLo = NaN;
    if (diffs.length === 0) {
        ci = { lo: NaN, hi: NaN, halfWidth: NaN, meanDiff: NaN, nPairs: 0 };
    }
    else {
        const means = bootstrapMeans(diffs, { B: inp.bootstrap?.B, seed: inp.bootstrap?.seed });
        ci = ciFromMeans(means, seqMean(diffs), diffs.length, alpha);
        sigLo = ciFromMeans(means, seqMean(diffs), diffs.length, alphaSig).lo;
    }
    if (ci.nPairs < minPairs) {
        return { outcome: inp.budgetExhausted || inp.nMaxReached ? 'underpowered' : 'continue', ci, top, runnerUp };
    }
    if (ci.lo >= -eps && ci.hi <= eps)
        return { outcome: 'tie', ci, top, runnerUp };
    if (sigLo > 0 && ci.halfWidth <= eps)
        return { outcome: 'winner', ci, top, runnerUp };
    if (inp.budgetExhausted || inp.nMaxReached)
        return { outcome: 'underpowered', ci, top, runnerUp };
    return { outcome: 'continue', ci, top, runnerUp };
}
function nextRoundOverBudget(g) {
    if (g.total == null)
        return false;
    if (g.tuplesAttempted <= 0 || g.spentThisRun <= 0)
        return false;
    const perTuple = g.spentThisRun / g.tuplesAttempted;
    return g.remaining < perTuple * g.tuplesPerRound;
}

function satMean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function satStdev(xs) {
    if (xs.length < 2)
        return 0;
    const m = satMean(xs);
    return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}
function perCaseInfo(rows, opts = {}) {
    const floor = opts.floor ?? 0.05, ceiling = opts.ceiling ?? 0.95, stdevMax = opts.stdevMax ?? 0.05;
    const variants = [...new Set(rows.map((r) => r.variant))];
    const vMean = new Map();
    for (const v of variants)
        vMean.set(v, satMean(rows.filter((r) => r.variant === v).map((r) => r.score)));
    const overall = satMean([...vMean.values()]);
    const strong = variants.filter((v) => (vMean.get(v) ?? 0) >= overall);
    const weak = variants.filter((v) => (vMean.get(v) ?? 0) < overall);
    const cases = [...new Set(rows.map((r) => r.case))];
    return cases.map((c) => {
        const cr = rows.filter((r) => r.case === c);
        const scores = cr.map((r) => r.score);
        const pValue = satMean(scores);
        const sd = satStdev(scores);
        const caseScore = (vs) => satMean(vs.flatMap((v) => cr.filter((r) => r.variant === v).map((r) => r.score)));
        const discrimination = (strong.length && weak.length) ? caseScore(strong) - caseScore(weak) : 0;
        const klass = pValue <= floor && sd < stdevMax ? 'floor'
            : pValue >= ceiling && sd < stdevMax ? 'ceiling'
                : 'discriminating';
        return { case: c, pValue, stdev: sd, discrimination, class: klass };
    });
}
function saturationVerdict(info) {
    const informativeCases = info.filter((i) => i.class === 'discriminating').length;
    const saturated = informativeCases === 0;
    const ceil = info.filter((i) => i.class === 'ceiling').length;
    const flr = info.filter((i) => i.class === 'floor').length;
    const reasons = saturated ? [`0 discriminating cases (${ceil} ceiling, ${flr} floor) — harden cases`] : [];
    return { saturated, informativeCases, reasons };
}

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

function verdictRecord(inp) {
    const muCeiling = 0.85;
    let grade;
    if (inp.outcome === 'winner')
        grade = inp.score > 0 && inp.score <= muCeiling ? 'calibrated' : 'discriminating';
    else if (inp.outcome === 'tie')
        grade = 'discriminating';
    else if (inp.outcome === 'inconclusive_saturated')
        grade = 'saturated';
    else
        grade = 'underpowered';
    return { ...inp, grade, verdict_schema: 2 };
}

const A = typeof args === 'string' ? JSON.parse(args) : args;
const { skill_id, output_schema, variants, cases, run_dir, variance_ceiling } = A;
const epsilon = A.epsilon ?? 0.05;
const seedBatch = A.seed_batch ?? 5;
const nMax = A.n_max ?? 50;
if (!(seedBatch >= 1))
    throw new Error(`eval-sweep: seed_batch must be >= 1 (got ${JSON.stringify(A.seed_batch)})`);
if (!(nMax >= 1))
    throw new Error(`eval-sweep: n_max must be >= 1 (got ${JSON.stringify(A.n_max)})`);
const boot = A.bootstrap ?? { B: 2000, seed: 12345, alpha: 0.05 };
const tuplesPerRound = variants.length * cases.length * seedBatch;
const spent0 = budget.total != null ? budget.spent() : 0;
async function runTuple(v, c, k) {
    const dir = `${run_dir}/tuples/t${fnv1a(`${A.blind_salt ?? ''}|${v.id}|${c.id}|${k}`)}`;
    const prompt = `${v.prompt}\n\n## Working directory\nWrite all artifacts to: ${dir}\n` +
        `## Input\n${JSON.stringify(c.input, null, 2)}`;
    const output = await agent(prompt, { label: `exec:${v.id}/${c.id}#${k}`, phase: 'Execute', schema: output_schema, ...(A.model ? { model: A.model } : {}) });
    if (output == null)
        return null;
    const scorerPrompt = `Run: node ${A.repo_dir}/skill-eval-framework/dist/scorer/cli.js ${dir} ${c.assertions_path}\n` +
        `Report the JSON it prints verbatim as field "scorer". Then for each llm_judge in judge_deferred, ` +
        `evaluate the artifact at its path against its rubric and return {score, pass} in "judged" (one per ` +
        `judge): score is the rubric's continuous 0-1 score, pass its boolean. The sweep prefers the ` +
        `continuous score (lower variance than binary pass), so report it honestly, not just 0 or 1. ` +
        `Finally, write the exact same judged array as JSON to ${dir}/judge.json ([] when no judges were deferred).`;
    const graded = await agent(scorerPrompt, {
        label: `score:${v.id}/${c.id}#${k}`, phase: 'Score',
        ...(A.judge_model ? { model: A.judge_model } : {}),
        schema: { type: 'object', required: ['scorer'], additionalProperties: true,
            properties: { scorer: { type: 'object' }, judged: { type: 'array', items: { type: 'object' } } } },
    });
    if (graded == null)
        return null;
    const s = graded.scorer ?? {};
    const judged = graded.judged ?? [];
    const score = mergeTupleScore({ score: s.score ?? null, pendingJudges: !!s.pending_judges, judgeCount: (s.judge_deferred ?? []).length }, judged);
    return { variant: v.id, case: c.id, seed: k, score, dir, assertions_path: c.assertions_path };
}
const rows = [];
const variantIds = variants.map((v) => v.id);
let round = 0, k0 = 0, decision = null;
while (true) {
    phase('Execute');
    const batch = [];
    for (const v of variants)
        for (const c of cases)
            for (let k = k0; k < k0 + seedBatch; k++) {
                batch.push(() => runTuple(v, c, k));
            }
    const got = await parallel(batch);
    for (const r of got)
        if (r)
            rows.push(r);
    round++;
    k0 += seedBatch;
    phase('Decide');
    const sat = saturationVerdict(perCaseInfo(rows)).saturated;
    const budgetExhausted = nextRoundOverBudget({
        total: budget.total, remaining: budget.remaining(),
        spentThisRun: budget.total != null ? budget.spent() - spent0 : 0,
        tuplesAttempted: round * tuplesPerRound, tuplesPerRound,
    });
    const nMaxReached = k0 >= nMax;
    decision = decide({ rows, variantIds, epsilon, budgetExhausted, nMaxReached, saturated: sat, bootstrap: boot, looks: Math.ceil(nMax / seedBatch) });
    const dci = decision.ci;
    const ciTxt = dci == null ? ''
        : Number.isFinite(dci.lo) ? ` ci=[${dci.lo.toFixed(3)},${dci.hi.toFixed(3)}] nPairs=${dci.nPairs}`
            : ` ci=degenerate (nPairs=${dci.nPairs})`;
    log(`round ${round}: n=${k0}/var·case outcome=${decision.outcome}${ciTxt}`);
    if (decision.outcome !== 'continue')
        break;
}
const lb = buildLeaderboard(rows, variantIds, cases.length * k0);
const nTotal = rows.length;
const nFinal = decision.top ? rows.filter((r) => r.variant === decision.top).length : 0;
const dci = decision.ci;
const ci = dci && Number.isFinite(dci.lo)
    ? { lo: dci.lo, hi: dci.hi, halfWidth: dci.halfWidth, nPairs: dci.nPairs }
    : { lo: 0, hi: 0, halfWidth: 0, nPairs: 0 };
const topRow = decision.top ? lb.find((l) => l.variant === decision.top) : null;
const record = topRow ? verdictRecord({
    variant: decision.top, run_id: A.run_id ?? run_dir.split('/').pop(),
    score: topRow.mean, stdev: topRow.stdev, frozen_at: A.frozen_at ?? '',
    reference_model: A.model ?? 'unknown', judge_model: A.judge_model ?? 'session-default',
    discrimination: discrimination(lb), n_final: nFinal,
    ci, outcome: decision.outcome,
}) : null;
return {
    skill_id, leaderboard: lb, rows, outcome: decision.outcome, ci,
    perCaseInfo: perCaseInfo(rows), n_final: nFinal, n_total: nTotal,
    winner: record, grade: record?.grade ?? 'rejected', discrimination: discrimination(lb),
    verdict_schema: 2,
};
