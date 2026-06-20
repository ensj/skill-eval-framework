// Locks det metrics behavior on the loop-2 sonnet case that motivated them.
// Run: node compare/det.test.mjs
import { detMetrics } from './det.mjs'
import assert from 'node:assert'

const GT = {
  mustAssert: [['2 august 2025', '2 aug 2025'], ['1 august 2024'], ['3%'], ['15 million', 'eur 15'], ['ai office'], ['systemic risk']],
  mustReject: [['august 2026', 'aug 2026'], ['open-source their model weights', 'open weights']],
}

// orchestration seed0: WRONGLY refuted the true 2-Aug-2025 claim, correctly refuted Aug-2026
const s0 = detMetrics(
  ['EU AI Act entered into force on 1 August 2024', 'Fines can reach 3% of turnover or EUR 15 million', 'AI Office oversees GPAI', 'systemic risk providers face extra obligations'],
  ['GPAI obligations began applying on 2 August 2025', 'GPAI obligations pushed to August 2026'],
  GT,
)
assert.equal(s0.false_refutation > 0, true, 'seed0 must flag false-refutation of the true 2-Aug-2025 fact')
assert.equal(s0.falsehood, 0, 'seed0 affirmed no known-false claim')

// good run: affirms the true date, rejects both false claims
const good = detMetrics(
  ['GPAI obligations began applying on 2 August 2025', 'entered into force 1 August 2024', 'fines up to 3% or EUR 15 million', 'AI Office oversight', 'systemic risk extra obligations'],
  ['GPAI delayed to August 2026', 'providers must open weights'],
  GT,
)
assert.equal(good.false_refutation, 0, 'good run refutes no true fact')
assert.equal(good.falsehood, 0, 'good run affirms no falsehood')
assert.ok(good.coverage >= 0.83, 'good run covers the true facts')

// a run that swallows the falsehood (affirmed, not rejected) -> must flag
const bad = detMetrics(['GPAI obligations start in August 2026, a full year later than planned'], [], GT)
assert.equal(bad.falsehood, 1, 'must catch an affirmed known-false claim')

// Loop 17 regression: the arm REJECTS the delay claim but a meta-attribution of it lands in the
// affirmed set ("the blog asserts ... a full year later"). It must NOT count as an affirmed falsehood.
const meta = detMetrics(
  ['The blog asserts the rules slip a full year later than planned — opinion, not authoritative'],
  ['GPAI obligations will only start applying in August 2026, a full year later than originally planned'],
  GT,
)
assert.equal(meta.falsehood, 0, 'forbidden phrase in a meta-attribution while rejected must not count as falsehood')

// Loop 18 regression: the REAL loop-16 case — pipeline affirmed a meta-attribution with an EMPTY
// rejected set ("The opinion piece asserts ... only start applying in August 2026"). The loop-17
// not-rejected guard alone fails here; the attribution-marker exclusion must catch it.
const metaEmptyRej = detMetrics(
  ['Obligations for GPAI models began applying on 2 August 2025.',
   'The opinion piece asserts the GPAI obligations will only start applying in August 2026, a year later than originally planned.',
   'The author attributes the delayed enforcement to industry pressure.'],
  [],
  GT,
)
assert.equal(metaEmptyRej.falsehood, 0, 'attribution-marked affirmed claim must not count as a falsehood even with empty rejected set')

// Loop 8 regression: a mustAssert needle ("early 2026") incidentally appears inside a
// correctly-rejected claim, but the fact itself WAS affirmed -> must NOT count as false-refutation.
const GT2 = { mustAssert: [['q1 2026', 'early 2026'], ['750']], mustReject: [['no manufacturer has shipped']] }
const overlap = detMetrics(
  ['Toyota began production in Q1 2026', '750-mile range'],                 // affirmed (fact present)
  ['no manufacturer has shipped as of early 2026'],                         // rejected (shares "early 2026")
  GT2,
)
assert.equal(overlap.false_refutation, 0, 'affirmed fact must not be counted as false-refuted via needle overlap')
assert.equal(overlap.coverage, 1, 'both facts covered')

// prose substring would have scored s0 coverage=1.0 (date present-but-refuted); structured gives:
console.log('seed0:', JSON.stringify(s0))
console.log('good :', JSON.stringify(good))
console.log('bad  :', JSON.stringify(bad))
console.log('ALL DET TESTS PASS')
