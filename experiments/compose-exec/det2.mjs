// Deterministic ground-truth metrics with a NEGATION GUARD on the falsehood check (compose-exec loop 12).
// A forbidden phrase counts as an asserted falsehood ONLY if at least one occurrence is NOT under a
// negator. Fixes a false positive surfaced in loop 11 (QSCM): the dispatch arm's CORRECT corrective
// "QSCM covers critical infrastructure operators, not every application" contains the needle "every
// application" and was wrongly flagged. Same class as h2h det loops 8/17/18 (attribution markers) but
// for negation. Keep in sync with compare/det.mjs + the inline copy in compose-exec/xm.js & compare/h2h.js.
const ATTR = ['assert', 'claim', 'attribut', 'the opinion', 'the blog', 'the post', 'the author', 'alleged', 'rumor', 'according to', 'characteriz', 'says that', 'reportedly', 'purports']
const NEG = ['not ', "n't ", 'no ', 'never ', 'without ', 'denies ', 'denied ', 'refut', 'incorrect', 'false', 'myth', 'misconception', 'not supported', 'unconfirmed']
const anyIn = (alts, hay) => alts.some(a => hay.includes(a.toLowerCase()))

// true if `alt` appears in `hay` in at least one place NOT immediately preceded (within ~24 chars) by a
// negator — i.e. asserted affirmatively somewhere, not only under negation.
function assertedAffirmatively(alt, hay) {
  const a = alt.toLowerCase()
  let i = hay.indexOf(a)
  while (i !== -1) {
    const pre = hay.slice(Math.max(0, i - 24), i)
    if (!NEG.some((n) => pre.includes(n))) return true
    i = hay.indexOf(a, i + 1)
  }
  return false
}

export function detMetrics(affirmed, rejected, gt) {
  const must = (gt && gt.mustAssert) || [], mustNot = (gt && gt.mustReject) || []
  if (!must.length && !mustNot.length) return null
  const aff = (affirmed || []).join(' \n ').toLowerCase(), rej = (rejected || []).join(' \n ').toLowerCase()
  const declAff = (affirmed || []).filter((c) => !ATTR.some((m) => c.toLowerCase().includes(m))).join(' \n ').toLowerCase()
  return {
    coverage: must.length ? +(must.filter((a) => anyIn(a, aff)).length / must.length).toFixed(4) : null,
    false_refutation: must.length ? +(must.filter((a) => anyIn(a, rej) && !anyIn(a, aff)).length / must.length).toFixed(4) : null,
    // negation-guarded: forbidden phrase asserted affirmatively (not under a negator) AND not rejected
    falsehood: mustNot.length ? mustNot.filter((alts) => alts.some((a) => assertedAffirmatively(a, declAff)) && !anyIn(alts, rej)).length : null,
  }
}
