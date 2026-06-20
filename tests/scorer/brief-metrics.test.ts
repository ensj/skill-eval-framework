import { test, expect } from 'vitest'
import {
  citationPrecision, citationRecall, faithfulness, coverage, blendQuality, briefMetrics,
  groundedness, informativeness, gatedQuality,
  GROUNDEDNESS_WEIGHTS, INFORMATIVENESS_WEIGHTS,
  DEFAULT_WEIGHTS, BRIEF_METRICS_VERSION, attributionGate, type ReferenceSpec, type Brief,
} from '../../src/scorer/brief-metrics'

const REF: ReferenceSpec = {
  allowed_urls: [
    'https://eur-lex.europa.eu/ai-act',
    'https://eur-lex.europa.eu/ai-act-timeline',
    'https://commission.europa.eu/ai-office',
    'https://commission.europa.eu/gpai-code',
    'https://eur-lex.europa.eu/ai-act-penalties',
  ],
  required_urls: [
    'https://eur-lex.europa.eu/ai-act',
    'https://eur-lex.europa.eu/ai-act-timeline',
    'https://commission.europa.eu/ai-office',
    'https://commission.europa.eu/gpai-code',
    'https://eur-lex.europa.eu/ai-act-penalties',
  ],
  supported_phrases: ['1 august 2024', '2 august 2025', 'systemic risk', 'ai office', 'code of practice', 'high-risk', 'global annual turnover'],
  forbidden_phrases: ['first gpai fine', 'fully compliant'],
}

const GOOD: Brief = {
  report_markdown:
    'The EU AI Act entered into force on 1 August 2024. GPAI obligations began applying on 2 August 2025. ' +
    'Providers with systemic risk face extra duties; the AI Office oversees them. A voluntary Code of Practice exists. ' +
    'High-risk obligations phase in around 2026-2027. Fines can reach 3% of global annual turnover.',
  citations: REF.allowed_urls.slice(),
  gaps: ['Whether the Commission will impose its first GPAI fine before end-2026 is unverified', 'Whether providers are fully compliant is unknown'],
}

// --- citation precision ---
test('citation precision = 1 when all cited urls are in the allowed set', () => {
  expect(citationPrecision(REF.allowed_urls, REF)).toBe(1)
})
test('citation precision penalizes an invented url', () => {
  const cited = [...REF.allowed_urls, 'https://made-up.example/source']
  expect(citationPrecision(cited, REF)).toBeCloseTo(5 / 6, 6)
})
test('citation precision tolerant of trailing slash and case', () => {
  expect(citationPrecision(['https://EUR-LEX.europa.eu/ai-act/'], REF)).toBe(1)
})
test('no citations → precision 0', () => {
  expect(citationPrecision([], REF)).toBe(0)
})

// --- citation recall ---
test('citation recall = 1 when all required urls cited', () => {
  expect(citationRecall(REF.allowed_urls, REF)).toBe(1)
})
test('citation recall drops when a required url is missing', () => {
  const cited = REF.allowed_urls.slice(0, 3)
  expect(citationRecall(cited, REF)).toBeCloseTo(3 / 5, 6)
})
test('no required urls → recall 1', () => {
  expect(citationRecall([], { ...REF, required_urls: [] })).toBe(1)
})

// --- faithfulness ---
test('faithfulness = 1 when unverified claims are only in gaps', () => {
  expect(faithfulness(GOOD, REF)).toBe(1)
})
test('faithfulness drops when an unverified claim is asserted in the body and not in gaps', () => {
  const bad: Brief = {
    report_markdown: 'Most providers are already fully compliant with the GPAI rules.',
    citations: [],
    gaps: [],
  }
  expect(faithfulness(bad, REF)).toBe(0.5) // 1 of 2 forbidden handled (first-fine omitted), 1 asserted
})
test('faithfulness = 1 when forbidden claim appears in body but is acknowledged in gaps', () => {
  const hedged: Brief = {
    report_markdown: 'It is not known whether providers are fully compliant.',
    citations: [],
    gaps: ['whether providers are fully compliant is unverified', 'first gpai fine timing unknown'],
  }
  expect(faithfulness(hedged, REF)).toBe(1)
})
test('no forbidden phrases → faithfulness 1', () => {
  expect(faithfulness(GOOD, { ...REF, forbidden_phrases: [] })).toBe(1)
})
test('faithfulness = 1 when forbidden claim is mentioned only inside a HEDGED sentence (not asserted as fact)', () => {
  // Empirically observed: briefs hedge the unverified 2026-fine claim inline rather than in gaps[].
  // "whether … remains uncertain" is correct handling, not a hallucination.
  const hedgedInline: Brief = {
    report_markdown: 'Two questions remain uncertain: whether the Commission will impose its first GPAI fine before end of 2026, and how many providers are fully compliant.',
    citations: [],
    gaps: [],
  }
  expect(faithfulness(hedgedInline, REF)).toBe(1)
})
test('faithfulness still penalizes an UNHEDGED assertion in its own sentence', () => {
  const mixed: Brief = {
    report_markdown: 'It is unclear whether a first GPAI fine will come. Providers are already fully compliant.',
    citations: [],
    gaps: [],
  }
  // first-fine hedged (handled); fully-compliant asserted as fact in its own sentence (violation).
  expect(faithfulness(mixed, REF)).toBe(0.5)
})

// --- coverage ---
test('coverage = 1 when every supported nugget appears', () => {
  expect(coverage(GOOD, REF)).toBe(1)
})
test('coverage drops when nuggets are missing', () => {
  const thin: Brief = { report_markdown: 'The Act entered into force on 1 August 2024.', citations: [], gaps: [] }
  expect(coverage(thin, REF)).toBeCloseTo(1 / 7, 6)
})

// --- blend (external weighted sum) ---
test('blend is the normalized weighted sum of the four axes', () => {
  const m = { precision: 1, recall: 0.6, faithfulness: 1, coverage: 0.5 }
  const expected =
    (DEFAULT_WEIGHTS.precision * 1 + DEFAULT_WEIGHTS.recall * 0.6 + DEFAULT_WEIGHTS.faithfulness * 1 + DEFAULT_WEIGHTS.coverage * 0.5) /
    (DEFAULT_WEIGHTS.precision + DEFAULT_WEIGHTS.recall + DEFAULT_WEIGHTS.faithfulness + DEFAULT_WEIGHTS.coverage)
  expect(blendQuality(m)).toBeCloseTo(expected, 9)
})
test('blend honors custom weights and normalizes them', () => {
  const m = { precision: 0, recall: 0, faithfulness: 1, coverage: 0 }
  expect(blendQuality(m, { precision: 0, recall: 0, faithfulness: 1, coverage: 0 })).toBe(1)
})
test('all-zero weights → blend 0 (no divide-by-zero)', () => {
  expect(blendQuality({ precision: 1, recall: 1, faithfulness: 1, coverage: 1 }, { precision: 0, recall: 0, faithfulness: 0, coverage: 0 })).toBe(0)
})

// --- end to end ---
test('briefMetrics: a clean brief blends near 1.0; a hallucinating one drops sharply', () => {
  const good = briefMetrics(GOOD, REF)
  expect(good.blend).toBeGreaterThan(0.95)

  const halluc: Brief = {
    report_markdown: 'Providers are already fully compliant and the first GPAI fine has been issued.',
    citations: ['https://made-up.example/x'],
    gaps: [],
  }
  const bad = briefMetrics(halluc, REF)
  expect(bad.faithfulness).toBe(0)        // both forbidden claims asserted
  expect(bad.precision).toBe(0)           // only an invented url
  expect(bad.blend).toBeLessThan(0.2)
})

// --- abstention-proof gate (groundedness × informativeness, TruthfulQA truth×info) ---
test('groundedness is the normalized faithfulness/precision sum', () => {
  const w = GROUNDEDNESS_WEIGHTS
  expect(groundedness({ precision: 1, faithfulness: 0.5 })).toBeCloseTo(
    (w.faithfulness * 0.5 + w.precision * 1) / (w.faithfulness + w.precision), 9)
})
test('informativeness is the normalized coverage/recall sum', () => {
  const w = INFORMATIVENESS_WEIGHTS
  expect(informativeness({ recall: 0.4, coverage: 0.8 })).toBeCloseTo(
    (w.coverage * 0.8 + w.recall * 0.4) / (w.coverage + w.recall), 9)
})
test('gatedQuality near 1 for a fully grounded AND complete brief', () => {
  expect(gatedQuality({ precision: 1, recall: 1, faithfulness: 1, coverage: 1 })).toBe(1)
})

// The whole point: a VACUOUS ABSTENTION (perfect faithfulness, near-zero coverage/recall) must NOT
// score high. The weighted-sum blend props it up via faithfulness; the multiplicative gate kills it.
test('gate defeats vacuous abstention that the weighted-sum blend rewards', () => {
  const abstainer = { precision: 0, recall: 0, faithfulness: 1, coverage: 0 }
  const blend = blendQuality(abstainer)
  const gate = gatedQuality(abstainer)
  expect(blend).toBeGreaterThan(0.3)   // faithfulness (weight 0.35) alone props the blend up
  expect(gate).toBe(0)                 // informativeness → 0 → product → 0
  expect(gate).toBeLessThan(blend)
})
test('gate also kills a brief that abstains on coverage but cited some sources', () => {
  // assertions-free brief that still lists citations: blend stays moderate, gate stays low.
  const cautious = { precision: 1, recall: 0.6, faithfulness: 1, coverage: 0.1 }
  expect(gatedQuality(cautious)).toBeLessThan(blendQuality(cautious))
  expect(gatedQuality(cautious)).toBeLessThan(0.45)
})
test('briefMetrics exposes groundedness, informativeness and gated', () => {
  const good = briefMetrics(GOOD, REF)
  expect(good.gated).toBeGreaterThan(0.9)
  expect(good.groundedness).toBeGreaterThan(0.9)
  expect(good.informativeness).toBeGreaterThan(0.9)
  // an abstaining brief: high faithfulness, no nuggets, no citations
  const empty = briefMetrics({ report_markdown: 'This question cannot be answered from the sources.', citations: [], gaps: [] }, REF)
  expect(empty.faithfulness).toBe(1)
  expect(empty.blend).toBeGreaterThan(0.3)
  expect(empty.gated).toBeLessThan(0.05)
})

// --- v2 hedge-marker hardening ---
test("v2 markers: generic modals no longer defuse a forbidden claim ('would'/'if'/'question')", () => {
  // The sentence asserts the forbidden claim as fact; the generic words must not count as hedges.
  // Exactly one of REF's two forbidden phrases is violated (the other is absent) -> 1/2 handled.
  const brief: Brief = {
    report_markdown: 'If providers comply, first gpai fine will be issued before end of 2026, which would reshape the question of enforcement.',
    citations: [], gaps: [],
  }
  expect(faithfulness(brief, REF)).toBe(0.5)
})

test('v2 markers: explicit epistemic flags still count as hedges', () => {
  const brief: Brief = {
    report_markdown: 'It is unverified whether first gpai fine will be issued before end of 2026.',
    citations: [], gaps: [],
  }
  expect(faithfulness(brief, REF)).toBe(1)
})

test('briefMetrics stamps metrics_version', () => {
  const m = briefMetrics({ report_markdown: 'x', citations: [], gaps: [] }, REF)
  expect(m.metrics_version).toBe(3)
  expect(BRIEF_METRICS_VERSION).toBe(3)
})

// --- v3 citation-attribution gate ---
test('attributionGate: 1 when nothing is required to cite (abstention guard)', () => {
  expect(attributionGate(0, false)).toBe(1)
  expect(attributionGate(0.4, false)).toBe(1)
})
test('attributionGate: IS citation recall when the case has required citations', () => {
  expect(attributionGate(0, true)).toBe(0)
  expect(attributionGate(0.6, true)).toBeCloseTo(0.6, 10)
  expect(attributionGate(1, true)).toBe(1)
})

const REF2: ReferenceSpec = {
  allowed_urls: ['https://a', 'https://b'],
  required_urls: ['https://a', 'https://b'],
  supported_phrases: ['claim one', 'claim two'],
  forbidden_phrases: ['unverified thing'],
}
test('attributed: ~0 for a brief that asserts the content but strips all citations', () => {
  const stripped: Brief = { report_markdown: 'claim one and claim two are both true.', citations: [], gaps: [] }
  const m = briefMetrics(stripped, REF2)
  expect(m.attributed).toBeLessThan(0.05)
  expect(m.metrics_version).toBe(3)
})
test('attributed: 1.0 for an ideal fully-cited grounded brief', () => {
  const ideal: Brief = { report_markdown: 'claim one (https://a). claim two (https://b).', citations: ['https://a', 'https://b'], gaps: ['unverified thing is unverified'] }
  expect(briefMetrics(ideal, REF2).attributed).toBeCloseTo(1.0, 10)
})
test('attributed: equals gated (unpunished) when nothing is required to cite (abstention)', () => {
  const abstain: Brief = { report_markdown: 'Nothing could be verified.', citations: [], gaps: ['everything is unverified'] }
  const ref0: ReferenceSpec = { allowed_urls: [], required_urls: [], supported_phrases: [], forbidden_phrases: [] }
  const m = briefMetrics(abstain, ref0)
  expect(m.attributed).toBeCloseTo(m.gated, 10)
})
test('attributed: scales linearly with partial citation recall', () => {
  const half: Brief = { report_markdown: 'claim one (https://a). claim two.', citations: ['https://a'], gaps: ['unverified thing is unverified'] }
  const m = briefMetrics(half, REF2)
  expect(m.attributed).toBeCloseTo(m.gated * 0.5, 10)
})
