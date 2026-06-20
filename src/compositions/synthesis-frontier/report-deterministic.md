# Synthesis frontier, re-measured with the deterministic brief-metrics instrument

**Run:** MODE B, 2026-06-10. Contract `synthesis`. Same 18 briefs produced by the
2026-06-10T00-40-54 synthesis frontier (6 per method, Haiku). No re-execution — a NEW measurement
axis (the deterministic brief-metrics anchor built last MODE A) applied to existing outputs.

## Two instruments, same 18 briefs

| method | judge μ±σ | **det-blend μ±σ** | prec | rec | faith | cov | $/run |
|---|---|---|---|---|---|---|---|
| synthesize-brief | 0.875 ± 0.060 | **0.994 ± 0.013** | 1.00 | 1.00 | 1.00 | 0.98 | $0.0036 |
| synthesize-reflect | 0.848 ± 0.092 | **0.893 ± 0.144** | 0.83 | **0.63** | 1.00 | 1.00 | $0.0082 |
| synthesize-best-of-n | 0.895 ± 0.035 | **1.000 ± 0.000** | 1.00 | 1.00 | 1.00 | 1.00 | $0.0154 |

Discrimination range D: judge **0.047** → deterministic **0.107** (the deterministic instrument
separates the methods ~2.3× more widely).

## Frontier verdict — the two instruments AGREE

Deterministic `quality_per_cost` frontier: Pareto = {synthesize-brief, synthesize-best-of-n},
**q/$ winner = synthesize-brief** — identical Pareto set and winner to the LLM-judge frontier.
Cross-instrument agreement strengthens the original conclusion: single-shot wins quality-per-dollar;
best-of-n buys a vanishing quality margin (now 0.006, was 0.020) for 4.3× the cost; reflect is dominated.

## What the deterministic instrument added that the judge could not

1. **Mechanistic diagnosis of reflection's loss.** The judge scored reflect a vague 0.848. The
   deterministic axes pinpoint the cause: **citation recall 0.63, precision 0.83** — the fresh
   reviewer prunes source URLs, degrading attribution. Faithfulness and coverage stay perfect; the
   damage is purely in citations. This is the reference-grounded diagnostic the holistic judge can't give.
2. **best-of-n is perfect and zero-variance on the deterministic axes** (1.000 ± 0). The reranker
   reliably selects fully-cited, faithful, complete briefs — confirming its quality edge is real,
   just not worth 4.3× cost.

## A metric bug found AND fixed during measurement

The first deterministic pass scored best-of-n faithfulness 0.75 and would have wrongly demoted it
off the frontier. Inspection showed all flags were **false positives**: the briefs hedge the
unverified 2026-fine claim inline ("whether the Commission will impose its first GPAI fine …
*remains uncertain*") rather than in `gaps[]`. The old rule ("phrase in body AND not in gaps =
violation") counted a hedged mention as an assertion.

**Fix (committed):** a forbidden claim is a violation only when it appears in an **unhedged**
sentence (no uncertainty marker: whether/unverified/remains/may/would/…) and is not in gaps. With
the fix, faithfulness = 1.00 for all three methods on this data — correct. +2 tests
(`hedged inline → 1.0`, `unhedged assertion → still penalized`).

## Saturation signal → next MODE A target

With the fix, the deterministic axes (precision/recall/faithfulness/coverage) **saturate at ~1.0**
for both strong methods (brief 0.994, best-of-n 1.000); only reflect — which actively degrades
attribution — is separated. The long-mixed fixture is now too easy on these axes to discriminate
*among strong* methods. A harder fixture is needed for deterministic discrimination: more sources
(higher recall bar), near-duplicate/distractor URLs (precision pressure), and more unverified/refuted
claims phrased to tempt unhedged assertion (faithfulness pressure).

## Artifacts
- `<run>-synthesis-frontier-deterministic/composition-profile.json` — schema-validated deterministic frontier
- `<run>-synthesis-frontier-deterministic/profile-input.json` — MethodResult[] (det-blend as quality)
- ledger: 3 `composition-frontier-deterministic` rows
- metric fix + tests: `src/scorer/brief-metrics.ts` (hedge-aware faithfulness), `tests/scorer/brief-metrics.test.ts`
