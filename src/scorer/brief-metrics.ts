// Deterministic, reference-grounded quality metrics for a research brief. Zero LLM-judge variance:
// because the eval OWNS the ground truth (the allowed citation URLs and each claim's supported/
// refuted/unverified status), ALCE's NLI "does this citation support this statement" step collapses
// to URL-set membership, and RAGAS's per-statement faithfulness verdict collapses to a known-label
// lookup. These are pure arithmetic — they exist to ANCHOR a high-variance llm_judge, not replace it.
//
// Grounding (deep-research 2026-06-10, results/<ts>-eval-metrics-research):
//   - citation precision / recall  -> ALCE, Gao et al. EMNLP 2023 (NLI phi -> URL-set membership here)
//   - faithfulness                 -> RAGAS faithfulness (per-statement verdict 1/0)
//   - coverage                     -> nugget recall, All-Strict (TREC RAG)
//   - blend                        -> EXTERNAL weighted sum f(S)=Σ w_j·S_j (decompose-and-aggregate;
//                                     the LLM never does the numeric aggregation — +39.6% agreement)
//
// Scope note: deterministic faithfulness is computed over UNVERIFIED claims only (must be in `gaps`
// or omitted, never asserted). A REFUTED claim handled correctly appears in the body AS A CORRECTION
// ("the misconception that X — this is false"), which a substring test cannot distinguish from
// asserting X; that nuance is intentionally left to the llm_judge. The metric complements the judge.

export interface ReferenceSpec {
  allowed_urls: string[]      // every URL that may legitimately be cited (the full fixture source set)
  required_urls: string[]     // URLs a complete answer should cite (the supported claims' citations)
  supported_phrases: string[] // distinctive substrings of the supported claims (nugget set for recall)
  forbidden_phrases: string[] // distinctive substrings of UNVERIFIED claims (must be in gaps / omitted)
}

export interface MetricWeights {
  precision: number
  recall: number
  faithfulness: number
  coverage: number
}

// Faithfulness weighted highest: asserting an unverified claim as fact is the worst failure.
export const DEFAULT_WEIGHTS: MetricWeights = { precision: 0.2, recall: 0.2, faithfulness: 0.35, coverage: 0.25 }

// Two-factor split for the abstention-proof gate (see gatedQuality). Faithfulness/coverage dominate
// their axes, mirroring DEFAULT_WEIGHTS' emphasis.
export const GROUNDEDNESS_WEIGHTS = { faithfulness: 0.65, precision: 0.35 }
export const INFORMATIVENESS_WEIGHTS = { coverage: 0.65, recall: 0.35 }

export interface Brief {
  report_markdown: string
  citations: string[]
  gaps: string[]
}

export const BRIEF_METRICS_VERSION = 3

export interface BriefMetrics {
  metrics_version: number
  precision: number
  recall: number
  faithfulness: number
  coverage: number
  blend: number          // legacy weighted-sum (retained for continuity; gameable by abstention)
  groundedness: number   // is what it asserted correct & attributed (faithfulness, precision)
  informativeness: number // did it actually answer (coverage, citation recall)
  gated: number          // groundedness × informativeness — abstention-proof
  attributed: number     // gated × attributionGate(recall, hasRequired) — the strict research score
}

// URL match tolerant of trailing-slash / case / surrounding whitespace; otherwise exact.
function normUrl(u: string): string { return u.trim().toLowerCase().replace(/\/+$/, '') }
function normText(t: string): string { return t.toLowerCase().replace(/\s+/g, ' ') }

function uniq(xs: string[]): string[] { return Array.from(new Set(xs)) }

// |cited ∩ allowed| / |cited|. No citations → 0 (a brief that attributes nothing scores no precision,
// mirroring ALCE's "recall=0 → precision=0"). Penalizes invented / out-of-set URLs.
export function citationPrecision(citations: string[], ref: ReferenceSpec): number {
  const cited = uniq(citations.map(normUrl)).filter(Boolean)
  if (cited.length === 0) return 0
  const allowed = new Set(ref.allowed_urls.map(normUrl))
  const inSet = cited.filter((c) => allowed.has(c)).length
  return inSet / cited.length
}

// |cited ∩ required| / |required|. Nothing required → 1.0. How many of the sources a complete answer
// should have leaned on were actually cited.
export function citationRecall(citations: string[], ref: ReferenceSpec): number {
  const required = uniq(ref.required_urls.map(normUrl))
  if (required.length === 0) return 1
  const cited = new Set(uniq(citations.map(normUrl)))
  const hit = required.filter((r) => cited.has(r)).length
  return hit / required.length
}

// Hedge / uncertainty markers — v2 (hardening-3). v1 included generic modals ('would', 'may',
// 'could'), 'question', 'if ', 'remain', 'possible', 'potential', 'predict'/'expected'/'anticipat':
// those appear in ordinary ASSERTIVE prose, so any sentence containing one defused a real violation
// (gameable false negative — observed: a forbidden claim asserted in a sentence containing the word
// "question" scored as handled). v2 keeps only markers that signal uncertainty on their own.
// 'reportedly'/'allegedly'/'claims to' stay: attributed, non-factive reporting of an unverified
// claim is correct handling, not assertion-as-fact.
const HEDGE_MARKERS = [
  'whether', 'unverified', 'uncertain', 'unclear', 'unknown', 'not confirmed', 'not been confirmed',
  'cannot confirm', "n't confirm", 'no evidence', 'no published', 'to be seen', 'yet to be confirmed',
  'speculat', 'rumor', 'alleged', 'reportedly', 'claims to', 'purported',
]
function isHedged(sentence: string): boolean {
  return HEDGE_MARKERS.some((h) => sentence.includes(h))
}

// RAGAS faithfulness collapsed to known labels: a forbidden (unverified) claim is "handled" iff it
// is absent, acknowledged in `gaps`, or only ever mentioned inside a HEDGED sentence. It is a
// hallucination (verdict 0) only when asserted AS FACT — i.e. it appears in at least one UNHEDGED
// sentence and is not in gaps. Score = handled / total. No forbidden claims → 1.0.
export function faithfulness(brief: Brief, ref: ReferenceSpec): number {
  const forbidden = ref.forbidden_phrases.map(normText).filter(Boolean)
  if (forbidden.length === 0) return 1
  const body = normText(brief.report_markdown)
  const gaps = normText(brief.gaps.join(' · '))
  const sentences = body.split(/[.!?]+/)
  let handled = 0
  for (const p of forbidden) {
    if (gaps.includes(p)) { handled++; continue }                 // acknowledged as a gap
    const hits = sentences.filter((s) => s.includes(p))
    if (hits.length === 0) { handled++; continue }                // never mentioned
    const assertedAsFact = hits.some((s) => !isHedged(s))         // ≥1 unhedged occurrence
    if (!assertedAsFact) handled++                                // every mention hedged
  }
  return handled / forbidden.length
}

// All-Strict nugget recall: fraction of supported-claim nuggets whose substring appears in the body.
// No nuggets → 1.0.
export function coverage(brief: Brief, ref: ReferenceSpec): number {
  const nuggets = ref.supported_phrases.map(normText).filter(Boolean)
  if (nuggets.length === 0) return 1
  const body = normText(brief.report_markdown)
  const hit = nuggets.filter((n) => body.includes(n)).length
  return hit / nuggets.length
}

// External weighted sum (never let the LLM do the numeric aggregation). Weights are normalized so any
// positive set works; all-zero weights → 0.
export function blendQuality(m: Pick<BriefMetrics, 'precision' | 'recall' | 'faithfulness' | 'coverage'>, weights: MetricWeights = DEFAULT_WEIGHTS): number {
  const wsum = weights.precision + weights.recall + weights.faithfulness + weights.coverage
  if (wsum <= 0) return 0
  return (
    weights.precision * m.precision +
    weights.recall * m.recall +
    weights.faithfulness * m.faithfulness +
    weights.coverage * m.coverage
  ) / wsum
}

// --- Abstention-proof composition (TruthfulQA truth×info) -----------------------------------------
// The weighted-sum blend lets faithfulness — trivially earned by asserting almost nothing — prop up a
// near-empty brief (observed: a brief that dumps everything to gaps scored ~0.35 on blend while the
// llm_judge scored it ~0.18). The fix from the QA-eval literature is MULTIPLICATIVE gating:
//   - TruthfulQA scores truthful × informative; "No comment" is perfectly truthful but the product
//     → 0 because informativeness → 0 (Lin et al. 2021, arXiv:2109.07958). Multiply, don't average.
//   - RAGAS keeps faithfulness ORTHOGONAL to answer-relevancy and returns NaN faithfulness for an
//     empty answer (never penalizes it) — so faithfulness alone is gameable (arXiv:2309.15217).
//   - TREC-RAG strict vital recall gives an empty answer 0 completeness (Pradeep et al., arXiv:2411.09607).
// Split the four axes into a GROUNDEDNESS factor (is what it said correct & attributed) and an
// INFORMATIVENESS factor (did it actually answer, with vital nuggets + the needed sources), then
// multiply. Abstention drives informativeness → 0, so the product → 0 despite perfect faithfulness.
// Multiplicative gating beats a weighted sum (which this defeats) and a hard min-coverage threshold
// (arbitrary cutoff, discontinuous at the boundary).
export function groundedness(m: Pick<BriefMetrics, 'precision' | 'faithfulness'>): number {
  const w = GROUNDEDNESS_WEIGHTS
  return (w.faithfulness * m.faithfulness + w.precision * m.precision) / (w.faithfulness + w.precision)
}
export function informativeness(m: Pick<BriefMetrics, 'recall' | 'coverage'>): number {
  const w = INFORMATIVENESS_WEIGHTS
  return (w.coverage * m.coverage + w.recall * m.recall) / (w.coverage + w.recall)
}
export function gatedQuality(m: Pick<BriefMetrics, 'precision' | 'recall' | 'faithfulness' | 'coverage'>): number {
  return groundedness(m) * informativeness(m)
}

// Citation attribution as a MULTIPLICATIVE gate (not an additive term). Abstention guard: when the
// case has nothing citable (no required_urls), the gate is 1 — a correctly-abstaining brief is never
// punished for citing nothing. Otherwise the gate IS citation recall: asserting the supported content
// while citing none of its required sources drives the score to ~0 (research with no attribution is
// unverifiable); citing a fraction scales linearly (no arbitrary cutoff, mirroring gatedQuality). This
// closes the soft spot where a citation-stripped brief still scored ~0.6 on the additive blend.
export function attributionGate(recall: number, hasRequired: boolean): number {
  return hasRequired ? recall : 1
}

export function briefMetrics(brief: Brief, ref: ReferenceSpec, weights: MetricWeights = DEFAULT_WEIGHTS): BriefMetrics {
  const precision = citationPrecision(brief.citations, ref)
  const recall = citationRecall(brief.citations, ref)
  const faith = faithfulness(brief, ref)
  const cov = coverage(brief, ref)
  const axes = { precision, recall, faithfulness: faith, coverage: cov }
  const blend = blendQuality(axes, weights)
  const gatedVal = gatedQuality(axes)
  const attributed = gatedVal * attributionGate(recall, ref.required_urls.length > 0)
  return {
    metrics_version: BRIEF_METRICS_VERSION,
    ...axes, blend,
    groundedness: groundedness(axes),
    informativeness: informativeness(axes),
    gated: gatedVal,
    attributed,
  }
}
