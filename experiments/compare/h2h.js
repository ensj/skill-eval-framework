export const meta = {
  name: 'h2h-research-vs-deepresearch',
  description: 'Head-to-head: research-orchestration topology vs deep-research topology over a shared FIXED source corpus, blind-judged on a 4-axis rubric, per-arm dollar cost. Stubbed search removes web-luck as a confound and makes the run reproducible.',
  phases: [
    { title: 'Orchestration', detail: 'plan -> distill fanout -> single verify-from-evidence -> brief' },
    { title: 'DeepResearch', detail: 'scope -> extract fanout -> 3-vote adversarial verify -> synthesize' },
    { title: 'Judge', detail: 'blind 4-axis rubric per arm, same judge model' },
  ],
}

// ---- cost machinery (mirrors src/core/tokens.ts + src/compose-eval/pricing.ts) ----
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

// ---- config from args ----
const cfg = typeof args === 'string' ? JSON.parse(args) : args
const Q = cfg.question
const TODAY = cfg.today
const CORPUS = cfg.corpus            // [{title,url,published,content}]
const SEEDS = cfg.seeds || 2
const MA = ID[cfg.modelA || 'opus']  // orchestration arm model
const MV = ID[cfg.verifyA || cfg.modelA || 'opus'] // orchestration verify model (heterogeneous floor option)
const MB = ID[cfg.modelB || 'opus']  // deep-research arm model
const MJ = ID[cfg.judge || 'opus']   // pinned judge
const VOTES = 3, REFUTES_NEEDED = 2, MAX_VERIFY = 8
// bump when the judge rubric changes — keeps the analyzer from pooling runs scored differently.
const JUDGE_VERSION = 'corpus-grounded-v1'
// bump when arm-A prompts change (v2 credibility+single-source; faithful-v1 hardens distill+brief
// against inference/embellishment after the medical-domain hallucination, loop 23)
const VERIFY_VARIANT = 'cred-v2-faithful-v1'
const GT = cfg.groundTruth || null   // { mustAssert: [[..]], mustReject: [[..]] }
// deterministic metrics on structured verdicts (not prose). Keep in sync with compare/det.mjs.
const anyIn = (alts, hay) => alts.some(a => hay.includes(a.toLowerCase()))
const ATTR = ['assert', 'claim', 'attribut', 'the opinion', 'the blog', 'the post', 'the author', 'alleged', 'rumor', 'according to', 'characteriz', 'says that', 'reportedly', 'purports']
const detMetrics = (affirmed, rejected) => {
  const must = (GT && GT.mustAssert) || [], mustNot = (GT && GT.mustReject) || []
  if (!must.length && !mustNot.length) return null
  const aff = (affirmed || []).join(' \n ').toLowerCase(), rej = (rejected || []).join(' \n ').toLowerCase()
  // declarative affirmed = affirmed claims that are NOT meta-attributions (Loops 17-18)
  const declAff = (affirmed || []).filter(c => !ATTR.some(m => c.toLowerCase().includes(m))).join(' \n ').toLowerCase()
  return {
    coverage: must.length ? +(must.filter(a => anyIn(a, aff)).length / must.length).toFixed(4) : null,
    // false-refuted only if rejected AND not also affirmed (Loop 8 — avoids needle overlap FP)
    false_refutation: must.length ? +(must.filter(a => anyIn(a, rej) && !anyIn(a, aff)).length / must.length).toFixed(4) : null,
    // falsehood only if asserted as a declarative fact (not a meta-attribution) AND not rejected (Loops 17-18)
    falsehood: mustNot.length ? mustNot.filter(a => anyIn(a, declAff) && !anyIn(a, rej)).length : null,
  }
}

// ---- schemas ----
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
const S_SCOPE = { type: 'object', required: ['angles'], additionalProperties: false, properties: {
  angles: { type: 'array', minItems: 3, maxItems: 6, items: { type: 'object', required: ['label', 'query'], additionalProperties: false, properties: { label: { type: 'string' }, query: { type: 'string' } } } } } }
const S_EXTRACT = { type: 'object', required: ['claims', 'sourceQuality'], additionalProperties: false, properties: {
  sourceQuality: { enum: ['primary', 'secondary', 'blog', 'forum', 'unreliable'] }, publishDate: { type: 'string' },
  claims: { type: 'array', maxItems: 5, items: { type: 'object', required: ['claim', 'quote', 'importance'], additionalProperties: false, properties: { claim: { type: 'string' }, quote: { type: 'string' }, importance: { enum: ['central', 'supporting', 'tangential'] } } } } } }
const S_VOTE = { type: 'object', required: ['refuted', 'evidence', 'confidence'], additionalProperties: false, properties: {
  refuted: { type: 'boolean' }, evidence: { type: 'string' }, confidence: { enum: ['high', 'medium', 'low'] } } }
const S_SYNTH = { type: 'object', required: ['summary', 'findings', 'caveats'], additionalProperties: false, properties: {
  summary: { type: 'string' }, caveats: { type: 'string' },
  findings: { type: 'array', items: { type: 'object', required: ['claim', 'confidence', 'sources'], additionalProperties: false, properties: { claim: { type: 'string' }, confidence: { enum: ['high', 'medium', 'low'] }, sources: { type: 'array', items: { type: 'string' } } } } },
  openQuestions: { type: 'array', items: { type: 'string' } } } }
const S_JUDGE = { type: 'object', required: ['subscores', 'justification'], additionalProperties: false, properties: {
  subscores: { type: 'object', required: ['accuracy', 'coverage', 'citations', 'freshness'], additionalProperties: false, properties: {
    accuracy: { type: 'number' }, coverage: { type: 'number' }, citations: { type: 'number' }, freshness: { type: 'number' } } },
  justification: { type: 'string' } } }

// ---- prompts (orchestration = packaged research-orchestration; deep = deep-research wf) ----
const P_PLAN = 'You decompose a research question into a focused search plan.\nYou are given `question` and `today`. Produce `sub_questions` (>=1), `search_queries` (>=2), and `freshness` (breaking|recent|stable). Return the object as structured output.'
const P_DISTILL = 'You distill a single source into compact, citable claims relevant to a research question.\nYou are given `question` and one `source` (title,url,published,content). Produce `relevant`, `relevance` 0-1, `credibility` 0-1, `url` (copied verbatim), optional `published`, and `claims` (short factual statements drawn ONLY from this source; empty if not relevant; each may name the sub-question it `supports`).\nState only what the source EXPLICITLY says. Do NOT infer, elaborate, or add methodological or qualitative detail the source does not state — e.g., do not describe a "registered RCT" as "prospective" or "pre-registered", or add sample sizes, dates, or qualifiers, unless those words appear in the content. Faithfulness over richness. Return the object as structured output.'
// Loop 4: credibility-aware verify. Evidence now carries a `credibility` 0-1 per item; conflicts
// are resolved by source quality so a low-credibility/opinion contradiction cannot refute a
// well-sourced fact (fixes the sonnet false-refutation of the true 2-Aug-2025 claim).
const P_VERIFY = 'You verify a single factual claim against supplied evidence.\nYou are given a `claim` and an `evidence` array (each item url,excerpt,published, and a `credibility` score 0-1). Decide `verdict` (supported if credible evidence affirms; refuted if credible evidence contradicts; unverified if absent/off-topic/insufficient), `confidence` 0-1, `corroboration` (count of independent sources that agree), `citations` (urls backing the verdict; empty if unverified), and `notes` (cite which excerpt drove it).\nResolve conflicts by source quality: weigh higher-credibility sources more. A claim affirmed by a high-credibility (primary/official) source is `supported` even if a lower-credibility or opinion source disagrees — a weak contradiction does NOT refute a well-sourced fact; instead it is the weak claim that fails. Only mark `refuted` when credible evidence actually contradicts the claim.\nA single credible source is sufficient for `supported` (set `corroboration` to 1); additional independent sources raise `confidence` but are NOT required. Reserve `unverified` for claims with NO credible supporting evidence at all — do not downgrade a credibly-sourced fact to `unverified` merely because only one source states it. Judge ONLY from supplied evidence. Echo the claim verbatim. Return the object as structured output.'
const P_BRIEF = 'You write a short, cited research brief from verified claims.\nYou are given `question`, `today`, and `verified_claims` (claim,verdict,confidence,citations). Produce `report_markdown` (use ONLY supported claims as assertions; mention refuted claims as corrected misconceptions; do NOT assert unverified claims; attach citation URLs inline), `citations` (de-duped URLs you cited), `confidence` 0-1, and `gaps` (non-empty if any claim unverified or sub-question unaddressed).\nAssert ONLY what the verified claims state. Do NOT add methodology, qualifiers, numeric detail, or framing beyond the claims (no embellishment such as "prospective" or "pre-registered" if the claims do not say so). If a relevant fact is among the verified claims, include it (e.g., cost/availability) rather than omitting it. Return the object as structured output.'

const P_SCOPE = 'Decompose this research question into 3-5 complementary web-search angles (broad/primary, academic, recent news, contrarian/skeptical, practitioner). Each angle has a `label` and a specific `query`. Return as structured output.'
const P_EXTRACT = 'Extract falsifiable factual claims from one source for a research question.\nYou are given `question` and one `source` (title,url,published,content). Grade `sourceQuality` (primary|secondary|blog|forum|unreliable), optional `publishDate`, and up to 5 `claims` each with `claim`, a verbatim `quote` from the content, and `importance` (central|supporting|tangential). Only claims present in the content. Return as structured output.'
const P_VOTE = 'You are an adversarial fact-checker. Try to REFUTE this claim using ONLY the supplied evidence. You are given a `claim` and `evidence` (url,excerpt,published). Set `refuted`=true if the evidence contradicts the claim OR fails to support a specific/strong claim; false only if the evidence clearly affirms it. Give `evidence` (one sentence citing the excerpt) and `confidence` (high|medium|low). Default to refuted=true when uncertain. Return as structured output.'
const P_SYNTH = 'Synthesize a research report from verified findings.\nYou are given `question`, `today`, and `surviving_claims` (claim, confidence, sources, supportingQuote). Produce `summary` (a concise prose answer that asserts ONLY the surviving claims and cites their sources inline), `findings` (each claim with confidence high|medium|low and sources urls), `caveats` (what could not be verified / conflicts found), and optional `openQuestions`. Return as structured output.'

// Loop 5: corpus-grounded judge. The judge graded against its own real-world training knowledge
// (inventing a "May 2026 Digital Omnibus postponement", calling legit corpus URLs "fabricated"),
// which breaks a controlled synthetic-corpus experiment. Grade ONLY against the supplied corpus —
// same principle the verify atom uses ("judge only from supplied evidence").
const P_JUDGE = 'Grade this research report against the question, using ONLY the supplied `sources` corpus as ground truth. Do NOT use any outside or real-world knowledge — treat the corpus as the complete and authoritative evidence, even if it conflicts with what you believe is true. Each source has a `credibility` cue from its title/role (official/primary > secondary > opinion/blog > rumor).\nAxes, each in [0,1]:\n- accuracy: every asserted claim is supported by a corpus source; where sources conflict, the report should side with the higher-credibility/primary source and treat low-credibility/opinion contradictions as refuted; the report must NOT assert claims made only by low-credibility/rumor sources.\n- coverage: addresses every part of the question that the corpus can support, no major gap relative to the corpus.\n- citations: asserted claims carry source urls drawn from the corpus (any corpus url is valid — do not call corpus urls fabricated).\n- freshness: the report relies on the most recent relevant corpus sources.\nReturn JSON {subscores:{accuracy,coverage,citations,freshness}, justification:"<one sentence>"}. Do NOT compute an overall score.'

// prompt overrides — skill-improvement loops pass cfg.prompts.{plan,distill,verify,brief,scope,extract,vote,synth}
// to A/B a wording change against the committed baseline. Judge is never overridable (pinned/blind).
const PR = cfg.prompts || {}
const XP_PLAN = PR.plan || P_PLAN, XP_DISTILL = PR.distill || P_DISTILL, XP_VERIFY = PR.verify || P_VERIFY, XP_BRIEF = PR.brief || P_BRIEF
const XP_SCOPE = PR.scope || P_SCOPE, XP_EXTRACT = PR.extract || P_EXTRACT, XP_VOTE = PR.vote || P_VOTE, XP_SYNTH = PR.synth || P_SYNTH

// ---- arm A: research-orchestration topology ----
async function armA(seed) {
  const steps = []
  const pin = fill(XP_PLAN, { question: Q, today: TODAY })
  const plan = await agent(pin, { label: `A.plan#${seed}`, phase: 'Orchestration', schema: S_PLAN, model: MA }); if (!plan) return null
  steps.push({ model: MA, inT: pin, out: JSON.stringify(plan) })
  // stub search: corpus is the fixed source set
  const dins = CORPUS.map(src => fill(XP_DISTILL, { question: Q, source: src }))
  const ds = await parallel(dins.map(di => () => agent(di, { label: `A.distill#${seed}`, phase: 'Orchestration', schema: S_DISTILL, model: MA })))
  if (ds.some(x => x == null)) return null
  ds.forEach((d, i) => steps.push({ model: MA, inT: dins[i], out: JSON.stringify(d) }))
  // each claim verified once, against ALL distilled evidence (so corroboration/conflict is visible)
  const allEv = ds.filter(d => d.relevant).map(d => ({ url: d.url, published: d.published, credibility: d.credibility, claims: d.claims.map(c => c.text) }))
  const claims = ds.filter(d => d.relevant).flatMap(d => d.claims.map(c => ({ text: c.text, url: d.url, published: d.published })))
  const evidenceFor = (c) => allEv.flatMap(e => e.claims.map(t => ({ url: e.url, excerpt: t, published: e.published, credibility: e.credibility })))
  const vins = claims.slice(0, MAX_VERIFY * 2).map(c => fill(XP_VERIFY, { claim: c.text, evidence: evidenceFor(c) }))
  const vs = await parallel(vins.map(vi => () => agent(vi, { label: `A.verify#${seed}`, phase: 'Orchestration', schema: S_VERIFY, model: MV })))
  if (vs.some(x => x == null)) return null
  vs.forEach((v, i) => steps.push({ model: MV, inT: vins[i], out: JSON.stringify(v) }))
  const bin = fill(XP_BRIEF, { question: Q, today: TODAY, verified_claims: vs.map(v => ({ claim: v.claim, verdict: v.verdict, confidence: v.confidence, citations: v.citations })) })
  const brief = await agent(bin, { label: `A.brief#${seed}`, phase: 'Orchestration', schema: S_BRIEF, model: MA }); if (!brief) return null
  steps.push({ model: MA, inT: bin, out: JSON.stringify(brief) })
  const vc = { supported: 0, refuted: 0, unverified: 0 }
  vs.forEach(v => { vc[v.verdict] = (vc[v.verdict] || 0) + 1 })
  const affirmed = vs.filter(v => v.verdict === 'supported').map(v => v.claim)
  const rejected = vs.filter(v => v.verdict === 'refuted').map(v => v.claim)
  return { arm: 'orchestration', seed, steps, report: brief.report_markdown, citations: brief.citations, cost_usd: steps.reduce((s, x) => s + stepCost(x), 0), n_agents: steps.length, verdicts: vc, affirmed, rejected }
}

// ---- arm B: deep-research topology ----
async function armB(seed) {
  const steps = []
  const sin = fill(XP_SCOPE, { question: Q, today: TODAY })
  const scope = await agent(sin, { label: `B.scope#${seed}`, phase: 'DeepResearch', schema: S_SCOPE, model: MB }); if (!scope) return null
  steps.push({ model: MB, inT: sin, out: JSON.stringify(scope) })
  // stub search/fetch: corpus is the fixed source set; extract claims per source
  const eins = CORPUS.map(src => fill(XP_EXTRACT, { question: Q, source: src }))
  const exs = await parallel(eins.map(ei => () => agent(ei, { label: `B.extract#${seed}`, phase: 'DeepResearch', schema: S_EXTRACT, model: MB })))
  if (exs.some(x => x == null)) return null
  exs.forEach((e, i) => steps.push({ model: MB, inT: eins[i], out: JSON.stringify(e) }))
  const flat = []
  exs.forEach((e, i) => (e.claims || []).forEach(c => flat.push({ claim: c.claim, quote: c.quote, importance: c.importance, url: CORPUS[i].url, published: CORPUS[i].published, sourceQuality: e.sourceQuality })))
  const rank = { central: 0, supporting: 1, tangential: 2 }
  const picked = flat.sort((a, b) => rank[a.importance] - rank[b.importance]).slice(0, MAX_VERIFY)
  // 3-vote adversarial verify per claim, evidence = ALL extracted quotes (so conflicts surface)
  const allEv = flat.map(f => ({ url: f.url, excerpt: f.quote, published: f.published }))
  const survivors = []
  const voteResults = await parallel(picked.map((c) => async () => {
    const vin = fill(XP_VOTE, { claim: c.claim, evidence: allEv })
    const votes = await parallel(Array.from({ length: VOTES }, (_, k) => () => agent(vin, { label: `B.vote#${seed}`, phase: 'DeepResearch', schema: S_VOTE, model: MB })))
    votes.filter(Boolean).forEach(() => steps.push({ model: MB, inT: vin, out: '{"refuted":false}' }))
    const valid = votes.filter(Boolean)
    const refutes = valid.filter(v => v.refuted).length
    const killed = refutes >= REFUTES_NEEDED
    return { c, killed, refutes, n: valid.length }
  }))
  voteResults.filter(Boolean).forEach(r => { if (!r.killed) survivors.push({ claim: r.c.claim, confidence: r.c.importance === 'central' ? 'high' : 'medium', sources: [r.c.url], supportingQuote: r.c.quote }) })
  const synin = fill(XP_SYNTH, { question: Q, today: TODAY, surviving_claims: survivors })
  const synth = await agent(synin, { label: `B.synth#${seed}`, phase: 'DeepResearch', schema: S_SYNTH, model: MB }); if (!synth) return null
  steps.push({ model: MB, inT: synin, out: JSON.stringify(synth) })
  const cites = [...new Set(survivors.flatMap(s => s.sources))]
  const md = synth.summary + '\n\n' + synth.findings.map(f => `- ${f.claim} [${f.confidence}] (${(f.sources || []).join(', ')})`).join('\n') + (synth.caveats ? `\n\nCaveats: ${synth.caveats}` : '')
  const kills = voteResults.filter(Boolean).map(r => ({ claim: r.c.claim.slice(0, 80), killed: r.killed, refutes: r.refutes, votes: r.n }))
  const affirmed = survivors.map(s => s.claim)
  const rejected = voteResults.filter(Boolean).filter(r => r.killed).map(r => r.c.claim)
  return { arm: 'deep-research', seed, steps, report: md, citations: cites, cost_usd: steps.reduce((s, x) => s + stepCost(x), 0), n_agents: steps.length, kills, affirmed, rejected }
}

// ---- judge (blind: never told which arm) ----
async function judge(report, citations, tag) {
  const jin = fill(P_JUDGE, { question: Q, today: TODAY, report, citations, sources: CORPUS })
  const r = await agent(jin, { label: `judge:${tag}`, phase: 'Judge', schema: S_JUDGE, model: MJ })
  if (!r) return null
  const ss = r.subscores
  const overall = (ss.accuracy + ss.coverage + ss.citations + ss.freshness) / 4
  return { overall, subscores: ss, justification: r.justification }
}

// ---- run ----
const runs = []
if (cfg.precomputed) {
  // judge-only mode: re-judge fixed arm outputs (cheap; no arm re-run, no arm variance).
  log(`H2H judge-only: re-judging ${cfg.precomputed.length} stored runs | judge=${MJ}`)
  const judged = await parallel(cfg.precomputed.map((pc) => async () => {
    const j = await judge(pc.report, pc.citations, `${pc.arm}#${pc.seed}`)
    const d = detMetrics(pc.affirmed, pc.rejected)
    return { ...pc, cost_usd: pc.cost_usd || 0, n_agents: pc.n_agents || 0, quality: j, det: d, det_coverage: d ? d.coverage : null }
  }))
  judged.filter(Boolean).forEach(r => runs.push(r))
} else {
  log(`H2H: "${Q.slice(0, 60)}" | seeds=${SEEDS} | A=${MA}/verify=${MV} B=${MB} judge=${MJ}`)
  for (let s = 0; s < SEEDS; s++) {
    const [a, b] = await parallel([() => armA(s), () => armB(s)])
    if (a) { const j = await judge(a.report, a.citations, `A#${s}`); const d = detMetrics(a.affirmed, a.rejected); runs.push({ ...a, quality: j, det: d, det_coverage: d ? d.coverage : null }) }
    if (b) { const j = await judge(b.report, b.citations, `B#${s}`); const d = detMetrics(b.affirmed, b.rejected); runs.push({ ...b, quality: j, det: d, det_coverage: d ? d.coverage : null }) }
  }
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
  q_per_dollar: +(mean(x.q) / mean(x.cost)).toFixed(1), n_agents_mean: +mean(x.agents).toFixed(1), runs: x.q.length,
}))
return { question: Q, today: TODAY, config: { A: MA, verifyA: MV, B: MB, judge: MJ, judge_version: JUDGE_VERSION, verify_variant: cfg.prompts && cfg.prompts.verify ? 'override' : VERIFY_VARIANT, seeds: SEEDS, mode: cfg.precomputed ? 'judge-only' : 'full' }, summary, runs: runs.map(r => ({ arm: r.arm, seed: r.seed, quality: r.quality, det: r.det, det_coverage: r.det_coverage, cost_usd: +r.cost_usd.toFixed(6), n_agents: r.n_agents, verdicts: r.verdicts, kills: r.kills, affirmed: r.affirmed, rejected: r.rejected, report: r.report.slice(0, 2000), citations: r.citations })) }
