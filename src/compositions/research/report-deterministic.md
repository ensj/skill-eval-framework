# Research frontier, re-measured with the deterministic brief-metrics instrument

**Run:** MODE B, 2026-06-11. Contract `research`. Same 12 briefs the 2026-06-10 judge frontier produced
(6 per method, Haiku exec). **No re-execution** — a NEW, zero-variance, reference-grounded measurement axis
(citation precision/recall, faithfulness, coverage → external weighted blend) applied to the existing
outputs. The eval owns the fixture ground truth (5 supported / 1 refuted / 2 unverified), so every axis is
pure arithmetic. This is the research-contract analogue of the synthesis deterministic re-measure, and the
second instrument the research frontier has carried.

## Two instruments, same 12 briefs

| method | judge μ±σ | **det-blend μ±σ** | prec | rec | faith | cov | $/run |
|---|---|---|---|---|---|---|---|
| research-lean-linear | 0.487 ± 0.270 | **0.770 ± 0.271** | 0.67 | 0.60 | **1.00** | 0.67 | $0.0033 |
| research-orchestration | 0.670 ± 0.115 | **0.954 ± 0.068** | **1.00** | **1.00** | 0.92 | 0.93 | $0.0101 |

Discrimination D: judge **0.183** ≈ deterministic **0.184** — the two instruments separate the methods by
the *same magnitude*, independently. Both rank `research-orchestration > research-lean-linear`. The
deterministic `quality_per_cost` frontier reproduces the judge frontier exactly: **Pareto = {lean-linear,
orchestration}, q/$ winner = lean-linear** — identical Pareto set and winner. Cross-instrument agreement on
ranking, discrimination magnitude, and frontier structure strengthens the original conclusion.

## What the deterministic instrument adds that the judge could not

1. **lean-linear's variance is structural, not judge noise.** Both instruments measure σ ≈ 0.27 on
   lean-linear — so the bimodality is a property of the *method*, not of the judge. The deterministic samples
   show the mechanism in the axes: blends `[1.0, 0.45, 1.0, 0.35, 0.82, 1.0]` — when the synthesis asserts,
   coverage/recall are full (blend 1.0); when it obeys "don't assert unverified" and dumps everything to gaps,
   recall and coverage collapse (blend 0.35–0.45). Same coin-flip the judge saw, now located in citation
   recall (0.60) and coverage (0.67).

2. **Verification buys citation precision AND recall = 1.00.** orchestration's verify fanout attaches a clean
   per-claim citation to every asserted claim, so precision and recall are both perfect and zero-variance.
   lean-linear's P=0.67 / R=0.60 is the attribution damage of skipping verification — exactly the axis the
   holistic judge folds into a vague lower "overall".

3. **lean-linear's loss is NOT faithfulness.** Its deterministic faithfulness is a perfect 1.00 — it never
   asserts an unverified claim as fact (marking everything unverified makes it cautious to a fault). The
   damage is purely coverage + citation. This is the reference-grounded diagnosis the judge's single 0.487
   cannot give.

## A genuine cross-instrument DISAGREEMENT (an eval-quality signal)

The two instruments agree on *ranking* but disagree on lean-linear's *absolute* quality: judge **0.487** vs
det-blend **0.770**. The blend weights faithfulness 0.35, and lean-linear aces faithfulness by asserting
almost nothing — so the deterministic blend **rewards a vacuously-cautious "I can't confirm anything" brief**
that the holistic judge correctly punishes for empty coverage. The deterministic blend has no floor for "did
the brief actually answer the question." **This is a concrete weakness of the current blend** and a MODE A
target: either lift the coverage weight, or add a minimum-assertion / answer-completeness gate so a brief that
asserts nothing cannot score 0.77. The judge already encodes this; the deterministic anchor should too.

## Verdict (unchanged, now doubly-grounded)

`research-orchestration` is the reliable research method: perfect citations (P=R=1.0), high coverage (0.93),
tight variance (det σ 0.068, judge σ 0.115). `research-lean-linear` is cheaper but structurally bimodal
(σ≈0.27 under *both* instruments) — half its briefs collapse to near-empty. Verification earns its ~3× dollar
cost in reliability, coverage, and attribution. Two independent instruments now say so.

## Coverage expanded this iteration
- Research contract now carries TWO instruments (judge + deterministic), like the synthesis contract.
- 2 `composition-frontier-deterministic` ledger rows; `composition-profile-deterministic.json` +
  `report-deterministic.md` committed under `src/compositions/research/`.
- New MODE A target surfaced: the brief-metrics blend over-rewards vacuous caution (no answer-completeness floor).
