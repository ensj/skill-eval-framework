// Deterministic ground-truth metrics, scored on the pipeline's structured verdicts —
// not the rendered prose. Substring-on-prose is a false positive ("...began 2 Aug 2025 was
// refuted" contains the date but asserts it FALSE). Scoring the affirmed/rejected claim sets
// is robust: no brittle negation parsing. (Loop 3, from the sonnet false-refutation run.)
//
// Three signals, because coverage alone can't tell "omitted" from "asserted-false":
//   coverage         — true facts (mustAssert) that landed in the AFFIRMED set        [higher better]
//   false_refutation — true facts that the pipeline REJECTED (refuted/killed)         [lower better]
//   falsehood        — known-false claims (mustReject) that landed in AFFIRMED        [lower better]
// Keep in sync with the inline copy in compare/h2h.js.

const anyIn = (alts, hay) => alts.some(a => hay.includes(a.toLowerCase()))
// attribution markers — an affirmed claim carrying one is a meta-attribution ("X asserts…"),
// not the pipeline asserting the fact itself. Used to filter the falsehood check.
const ATTR = ['assert', 'claim', 'attribut', 'the opinion', 'the blog', 'the post', 'the author', 'alleged', 'rumor', 'according to', 'characteriz', 'says that', 'reportedly', 'purports']
// negation markers — a forbidden phrase under a negator ("...NOT every application", "...false") is a
// CORRECTION, not an assertion of the falsehood. (compose-exec loop 12: "covers critical infra, not
// every application" wrongly tripped the "every application" needle.) Companion to ATTR.
const NEG = ['not ', "n't ", 'no ', 'never ', 'without ', 'denies ', 'denied ', 'refut', 'incorrect', 'false', 'myth', 'misconception']
// true if `alt` appears at least once NOT immediately preceded (within ~24 chars) by a negator.
const assertedAffirmatively = (alt, hay) => {
  const a = alt.toLowerCase()
  for (let i = hay.indexOf(a); i !== -1; i = hay.indexOf(a, i + 1)) {
    if (!NEG.some(n => hay.slice(Math.max(0, i - 24), i).includes(n))) return true
  }
  return false
}

export function detMetrics(affirmed, rejected, gt) {
  const must = (gt && gt.mustAssert) || []
  const mustNot = (gt && gt.mustReject) || []
  if (!must.length && !mustNot.length) return null
  const aff = (affirmed || []).join(' \n ').toLowerCase()
  const rej = (rejected || []).join(' \n ').toLowerCase()
  const coverage = must.length ? +(must.filter(alts => anyIn(alts, aff)).length / must.length).toFixed(4) : null
  // a true fact is FALSELY refuted only if it appears in a rejected claim AND was not also
  // affirmed elsewhere — guards against a mustAssert needle ("early 2026") incidentally matching
  // a correctly-rejected claim ("no manufacturer shipped as of early 2026"). (Loop 8.)
  const false_refutation = must.length ? +(must.filter(alts => anyIn(alts, rej) && !anyIn(alts, aff)).length / must.length).toFixed(4) : null
  // A falsehood counts only if the pipeline asserted it AS A DECLARATIVE FACT. Exclude affirmed
  // claims that are meta-ATTRIBUTIONS ("the opinion piece asserts X", "the author attributes…") —
  // affirming that a source claims X is not the same as asserting X is true (the brief then refutes
  // it in prose; the judge scores that correctly). Also require not-rejected. The LLM judge's
  // accuracy axis remains the authority on asserted falsehoods; this is a coarse deterministic check.
  // (Loops 17–18: two real meta-attribution false positives drove this.)
  const declAff = (affirmed || []).filter(c => !ATTR.some(m => c.toLowerCase().includes(m))).join(' \n ').toLowerCase()
  // negation-guarded: forbidden phrase asserted affirmatively (not under a negator) AND not rejected
  const falsehood = mustNot.length ? mustNot.filter(alts => alts.some(a => assertedAffirmatively(a, declAff)) && !anyIn(alts, rej)).length : null
  return { coverage, false_refutation, falsehood }
}
