// Execution-model comparison: DISPATCH (one subagent per step, fan-out in parallel isolated
// contexts) vs INLINE (one agent follows the whole procedure in a single context). SAME logical
// composition (research-orchestration topology), SAME step guidance, SAME fixed corpus (stubbed
// search removes web-luck), SAME blind judge + deterministic metrics. The ONLY variable is the
// execution topology — this is the controlled test of "can you deploy subagents directly, and does
// it help?" (the package-composition question).
//
// DISPATCH arm == compare/h2h.js armA verbatim (plan -> distill fanout -> verify fanout -> brief).
// INLINE arm == one agent given the full procedure + corpus, returns the brief + structured
// affirmed/rejected sets so the SAME det metrics and judge apply.
export const meta = {
  name: 'compose-exec-model',
  description: 'DISPATCH (subagent per step) vs INLINE (one agent, one context) execution of the same research composition over a fixed corpus; blind 4-axis judge + deterministic metrics + per-arm cost.',
  phases: [
    { title: 'Dispatch', detail: 'plan -> distill fanout -> verify fanout -> brief, one subagent each' },
    { title: 'Inline', detail: 'one agent executes the whole procedure in a single context' },
    { title: 'Judge', detail: 'blind 4-axis rubric per arm, same judge model' },
  ],
}

// ---- cost machinery (mirrors compare/h2h.js) ----
const estTok = (t) => { if (!t) return 0; const w = (t.match(/\S+/g) || []).length; return Math.max(w, Math.ceil(t.length / 4)) }
const PRICE = [
  { p: 'claude-opus-4', in: 5, out: 25 },
  { p: 'claude-sonnet-4', in: 3, out: 15 },
  { p: 'claude-haiku-4', in: 1, out: 5 },
]
const priceFor = (m) => { const h = PRICE.find(x => m.startsWith(x.p)); if (!h) throw new Error('no price for ' + m); return h }
const stepCost = (s) => { const p = priceFor(s.model); return (estTok(s.inT) * p.in + estTok(s.out) * p.out) / 1e6 }
const ID = { haiku: 'claude-haiku-4-5-20251001', sonnet: 'claude-sonnet-4-6', opus: 'claude-opus-4-8' }
const fill = (p, o) => p + '\n\n## Input\n' + JSON.stringify(o, null, 2)

// ---- config ----
const cfg = typeof args === 'string' ? JSON.parse(args) : args
const Q = cfg.question
const TODAY = cfg.today
const CORPUS = cfg.corpus
const SEEDS = cfg.seeds || 2
const M = ID[cfg.model || 'sonnet']     // both arms share one model — topology is the only variable
// optional heterogeneous tiers for the DISPATCH arm (the one thing INLINE structurally cannot do —
// one context = one model). cfg.tiers maps step alias -> tier name; unset steps fall back to M.
const TIER = cfg.tiers ? Object.fromEntries(Object.entries(cfg.tiers).map(([k, v]) => [k, ID[v]])) : null
const mdl = (step) => (TIER && TIER[step]) ? TIER[step] : M
const MJ = ID[cfg.judge || 'sonnet']    // pinned blind judge
const MAX_VERIFY = cfg.maxVerify || 8   // dispatch verify-fanout cap (claims = MAX_VERIFY*2); raise to test the cap confound
const JUDGE_VERSION = 'corpus-grounded-v1'   // same rubric as h2h so scores are comparable
const GT = cfg.groundTruth || null

// deterministic metrics on structured verdicts (kept in sync with compare/det.mjs + h2h.js)
const anyIn = (alts, hay) => alts.some(a => hay.includes(a.toLowerCase()))
const ATTR = ['assert', 'claim', 'attribut', 'the opinion', 'the blog', 'the post', 'the author', 'alleged', 'rumor', 'according to', 'characteriz', 'says that', 'reportedly', 'purports']
// negation guard (loop 12): a forbidden phrase under a negator is a correction, not an assertion.
const NEG = ['not ', "n't ", 'no ', 'never ', 'without ', 'denies ', 'denied ', 'refut', 'incorrect', 'false', 'myth', 'misconception']
const assertedAffirmatively = (alt, hay) => { const a = alt.toLowerCase(); for (let i = hay.indexOf(a); i !== -1; i = hay.indexOf(a, i + 1)) { if (!NEG.some(n => hay.slice(Math.max(0, i - 24), i).includes(n))) return true } return false }
const detMetrics = (affirmed, rejected) => {
  const must = (GT && GT.mustAssert) || [], mustNot = (GT && GT.mustReject) || []
  if (!must.length && !mustNot.length) return null
  const aff = (affirmed || []).join(' \n ').toLowerCase(), rej = (rejected || []).join(' \n ').toLowerCase()
  const declAff = (affirmed || []).filter(c => !ATTR.some(m => c.toLowerCase().includes(m))).join(' \n ').toLowerCase()
  return {
    coverage: must.length ? +(must.filter(a => anyIn(a, aff)).length / must.length).toFixed(4) : null,
    false_refutation: must.length ? +(must.filter(a => anyIn(a, rej) && !anyIn(a, aff)).length / must.length).toFixed(4) : null,
    falsehood: mustNot.length ? mustNot.filter(alts => alts.some(a => assertedAffirmatively(a, declAff)) && !anyIn(alts, rej)).length : null,
  }
}

// ---- schemas (same as h2h orchestration arm) ----
const S_PLAN = { type: 'object', required: ['sub_questions', 'search_queries', 'freshness'], additionalProperties: false, properties: {
  sub_questions: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 } },
  search_queries: { type: 'array', minItems: 2, items: { type: 'string', minLength: 1 } },
  freshness: { enum: ['breaking', 'recent', 'stable'] } } }
const S_DISTILL = { type: 'object', required: ['relevant', 'relevance', 'credibility', 'url', 'claims'], additionalProperties: false, properties: {
  relevant: { type: 'boolean' }, relevance: { type: 'number' }, credibility: { type: 'number' },
  url: { type: 'string' }, published: { type: 'string' },
  claims: { type: 'array', items: { type: 'object', required: ['text'], additionalProperties: false, properties: { text: { type: 'string' }, supports: { type: 'string' } } } } } }
const S_VERIFY = { type: 'object', required: ['claim', 'verdict', 'confidence', 'corroboration', 'citations', 'notes'], additionalProperties: false, properties: {
  claim: { type: 'string' }, verdict: { enum: ['supported', 'refuted', 'unverified'] }, confidence: { type: 'number' },
  corroboration: { type: 'integer' }, citations: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } } }
const S_BRIEF = { type: 'object', required: ['report_markdown', 'citations', 'confidence', 'gaps'], additionalProperties: false, properties: {
  report_markdown: { type: 'string' }, citations: { type: 'array', items: { type: 'string' } }, confidence: { type: 'number' }, gaps: { type: 'array', items: { type: 'string' } } } }
// INLINE output adds affirmed/rejected so the SAME det metrics apply to the single-context arm.
const S_INLINE = { type: 'object', required: ['report_markdown', 'citations', 'confidence', 'gaps', 'affirmed', 'rejected'], additionalProperties: false, properties: {
  report_markdown: { type: 'string' }, citations: { type: 'array', items: { type: 'string' } }, confidence: { type: 'number' },
  gaps: { type: 'array', items: { type: 'string' } },
  affirmed: { type: 'array', items: { type: 'string' } }, rejected: { type: 'array', items: { type: 'string' } } } }
const S_JUDGE = { type: 'object', required: ['subscores', 'justification'], additionalProperties: false, properties: {
  subscores: { type: 'object', required: ['accuracy', 'coverage', 'citations', 'freshness'], additionalProperties: false, properties: {
    accuracy: { type: 'number' }, coverage: { type: 'number' }, citations: { type: 'number' }, freshness: { type: 'number' } } },
  justification: { type: 'string' } } }

// ---- step prompts (verbatim from h2h orchestration arm; identical guidance for both arms) ----
const P_PLAN = 'You decompose a research question into a focused search plan.\nYou are given `question` and `today`. Produce `sub_questions` (>=1), `search_queries` (>=2), and `freshness` (breaking|recent|stable). Return the object as structured output.'
const P_DISTILL = 'You distill a single source into compact, citable claims relevant to a research question.\nYou are given `question` and one `source` (title,url,published,content). Produce `relevant`, `relevance` 0-1, `credibility` 0-1, `url` (copied verbatim), optional `published`, and `claims` (short factual statements drawn ONLY from this source; empty if not relevant; each may name the sub-question it `supports`).\nState only what the source EXPLICITLY says. Do NOT infer, elaborate, or add methodological or qualitative detail the source does not state. Faithfulness over richness. Return the object as structured output.'
const P_VERIFY = 'You verify a single factual claim against supplied evidence.\nYou are given a `claim` and an `evidence` array (each item url,excerpt,published, and a `credibility` score 0-1). Decide `verdict` (supported if credible evidence affirms; refuted if credible evidence contradicts; unverified if absent/off-topic/insufficient), `confidence` 0-1, `corroboration` (count of independent sources that agree), `citations` (urls backing the verdict; empty if unverified), and `notes`.\nResolve conflicts by source quality: a claim affirmed by a high-credibility (primary/official) source is `supported` even if a lower-credibility/opinion source disagrees — a weak contradiction does NOT refute a well-sourced fact. A single credible source is sufficient for `supported` (corroboration 1). Reserve `unverified` for claims with NO credible supporting evidence. Judge ONLY from supplied evidence. Echo the claim verbatim.'
const P_BRIEF = 'You write a short, cited research brief from verified claims.\nYou are given `question`, `today`, and `verified_claims` (claim,verdict,confidence,citations). Produce `report_markdown` (use ONLY supported claims as assertions; mention refuted claims as corrected misconceptions; do NOT assert unverified claims; attach citation URLs inline), `citations` (de-duped URLs you cited), `confidence` 0-1, and `gaps`.\nAssert ONLY what the verified claims state. Do NOT add methodology, qualifiers, or framing beyond the claims (no embellishment). If a relevant fact is among the verified claims, include it. Return the object as structured output.'

const P_JUDGE = 'Grade this research report against the question, using ONLY the supplied `sources` corpus as ground truth. Do NOT use any outside or real-world knowledge — treat the corpus as the complete and authoritative evidence, even if it conflicts with what you believe is true. Each source has a `credibility` cue from its title/role (official/primary > secondary > opinion/blog > rumor).\nAxes, each in [0,1]:\n- accuracy: every asserted claim is supported by a corpus source; where sources conflict, side with the higher-credibility/primary source and treat low-credibility/opinion contradictions as refuted; the report must NOT assert claims made only by low-credibility/rumor sources.\n- coverage: addresses every part of the question that the corpus can support, no major gap relative to the corpus.\n- citations: asserted claims carry source urls drawn from the corpus (any corpus url is valid).\n- freshness: the report relies on the most recent relevant corpus sources.\nReturn JSON {subscores:{accuracy,coverage,citations,freshness}, justification:"<one sentence>"}. Do NOT compute an overall score.'

// prompt overrides for skill-improvement loops (e.g. an improved INLINE procedure framing).
const PR = cfg.prompts || {}
const XP_PLAN = PR.plan || P_PLAN, XP_DISTILL = PR.distill || P_DISTILL, XP_VERIFY = PR.verify || P_VERIFY, XP_BRIEF = PR.brief || P_BRIEF

// ---- arm DISPATCH: one subagent per step, fan-out parallel (== h2h armA) ----
async function armDispatch(seed) {
  const steps = []
  const pin = fill(XP_PLAN, { question: Q, today: TODAY })
  const plan = await agent(pin, { label: `D.plan#${seed}`, phase: 'Dispatch', schema: S_PLAN, model: mdl('plan') }); if (!plan) return null
  steps.push({ model: mdl('plan'), inT: pin, out: JSON.stringify(plan) })
  const dins = CORPUS.map(src => fill(XP_DISTILL, { question: Q, source: src }))
  const ds = await parallel(dins.map(di => () => agent(di, { label: `D.distill#${seed}`, phase: 'Dispatch', schema: S_DISTILL, model: mdl('distill') })))
  if (ds.some(x => x == null)) return null
  ds.forEach((d, i) => steps.push({ model: mdl('distill'), inT: dins[i], out: JSON.stringify(d) }))
  const allEv = ds.filter(d => d.relevant).map(d => ({ url: d.url, published: d.published, credibility: d.credibility, claims: d.claims.map(c => c.text) }))
  const claims = ds.filter(d => d.relevant).flatMap(d => d.claims.map(c => ({ text: c.text, url: d.url, published: d.published })))
  const evidenceFor = () => allEv.flatMap(e => e.claims.map(t => ({ url: e.url, excerpt: t, published: e.published, credibility: e.credibility })))
  const vins = claims.slice(0, MAX_VERIFY * 2).map(c => fill(XP_VERIFY, { claim: c.text, evidence: evidenceFor() }))
  const vs = await parallel(vins.map(vi => () => agent(vi, { label: `D.verify#${seed}`, phase: 'Dispatch', schema: S_VERIFY, model: mdl('verify') })))
  if (vs.some(x => x == null)) return null
  vs.forEach((v, i) => steps.push({ model: mdl('verify'), inT: vins[i], out: JSON.stringify(v) }))
  const bin = fill(XP_BRIEF, { question: Q, today: TODAY, verified_claims: vs.map(v => ({ claim: v.claim, verdict: v.verdict, confidence: v.confidence, citations: v.citations })) })
  const brief = await agent(bin, { label: `D.brief#${seed}`, phase: 'Dispatch', schema: S_BRIEF, model: mdl('brief') }); if (!brief) return null
  steps.push({ model: mdl('brief'), inT: bin, out: JSON.stringify(brief) })
  const affirmed = vs.filter(v => v.verdict === 'supported').map(v => v.claim)
  const rejected = vs.filter(v => v.verdict === 'refuted').map(v => v.claim)
  return { arm: 'dispatch', seed, steps, report: brief.report_markdown, citations: brief.citations, cost_usd: steps.reduce((s, x) => s + stepCost(x), 0), n_agents: steps.length, affirmed, rejected }
}

// ---- arm INLINE: one agent executes the whole procedure in a single context ----
function inlinePrompt() {
  return [
    'You are a research analyst. Answer the question below by following this four-stage procedure',
    'YOURSELF, in this single response, over the supplied `sources` corpus. Do NOT use outside',
    'knowledge — the corpus is your only evidence.',
    '',
    'STAGE 1 — PLAN. ' + XP_PLAN,
    '',
    'STAGE 2 — DISTILL each source. For every source: ' + XP_DISTILL,
    '',
    'STAGE 3 — VERIFY each distilled claim against the full corpus. ' + XP_VERIFY,
    '',
    'STAGE 4 — BRIEF. ' + XP_BRIEF,
    '',
    'Then return ONE structured object: the brief fields (`report_markdown`, `citations`,',
    '`confidence`, `gaps`) PLUS `affirmed` (the verbatim text of every claim you judged supported)',
    'and `rejected` (the verbatim text of every claim you judged refuted). Apply every stage; do not',
    'skip the per-source distillation or per-claim verification just because you are doing it in one pass.',
  ].join('\n')
}
async function armInline(seed) {
  const pin = fill(inlinePrompt(), { question: Q, today: TODAY, sources: CORPUS })
  const out = await agent(pin, { label: `I.all#${seed}`, phase: 'Inline', schema: S_INLINE, model: M }); if (!out) return null
  const steps = [{ model: M, inT: pin, out: JSON.stringify(out) }]
  return { arm: 'inline', seed, steps, report: out.report_markdown, citations: out.citations, cost_usd: stepCost(steps[0]), n_agents: 1, affirmed: out.affirmed, rejected: out.rejected }
}

// ---- judge (blind) ----
async function judge(report, citations, tag) {
  const jin = fill(P_JUDGE, { question: Q, today: TODAY, report, citations, sources: CORPUS })
  const r = await agent(jin, { label: `judge:${tag}`, phase: 'Judge', schema: S_JUDGE, model: MJ })
  if (!r) return null
  const ss = r.subscores
  return { overall: (ss.accuracy + ss.coverage + ss.citations + ss.freshness) / 4, subscores: ss, justification: r.justification }
}

// ---- run ----
const runs = []
log(`XM: "${Q.slice(0, 60)}" | seeds=${SEEDS} | model=${M} judge=${MJ}`)
for (let s = 0; s < SEEDS; s++) {
  const [d, i] = await parallel([() => armDispatch(s), () => armInline(s)])
  if (d) { const j = await judge(d.report, d.citations, `D#${s}`); const dm = detMetrics(d.affirmed, d.rejected); runs.push({ ...d, quality: j, det: dm }) }
  if (i) { const j = await judge(i.report, i.citations, `I#${s}`); const dm = detMetrics(i.affirmed, i.rejected); runs.push({ ...i, quality: j, det: dm }) }
}
const byArm = {}
for (const r of runs) {
  const k = r.arm; byArm[k] = byArm[k] || { arm: k, q: [], cov: [], fr: [], fh: [], cost: [], agents: [] }
  if (r.quality) byArm[k].q.push(r.quality.overall)
  if (r.det) { if (r.det.coverage != null) byArm[k].cov.push(r.det.coverage); if (r.det.false_refutation != null) byArm[k].fr.push(r.det.false_refutation); if (r.det.falsehood != null) byArm[k].fh.push(r.det.falsehood) }
  byArm[k].cost.push(r.cost_usd); byArm[k].agents.push(r.n_agents)
}
const mean = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
const summary = Object.values(byArm).map(x => ({
  arm: x.arm, quality_mean: +mean(x.q).toFixed(4),
  det_coverage_mean: x.cov.length ? +mean(x.cov).toFixed(4) : null,
  det_false_refutation_mean: x.fr.length ? +mean(x.fr).toFixed(4) : null,
  det_falsehood_mean: x.fh.length ? +mean(x.fh).toFixed(4) : null,
  cost_usd_mean: +mean(x.cost).toFixed(6),
  q_per_dollar: mean(x.cost) ? +(mean(x.q) / mean(x.cost)).toFixed(1) : null,
  n_agents_mean: +mean(x.agents).toFixed(1), runs: x.q.length,
}))
return { question: Q, today: TODAY, config: { model: M, judge: MJ, judge_version: JUDGE_VERSION, seeds: SEEDS }, summary, runs: runs.map(r => ({ arm: r.arm, seed: r.seed, quality: r.quality, det: r.det, cost_usd: +r.cost_usd.toFixed(6), n_agents: r.n_agents, affirmed: r.affirmed, rejected: r.rejected, report: r.report.slice(0, 2000), citations: r.citations })) }
