# Synthesis-contract quality×cost frontier

**Run:** `2026-06-10T00-40-54-synthesis-frontier` · MODE B · contract `synthesis`
**Model:** Haiku (all steps; reference model in all three atoms' `winner.json`)
**Input:** fixed 10-claim fixture (7 supported / 1 refuted / 2 unverified), reused from
`synthesize-brief/evals/long-mixed`. No live web — the only variable is topology.
**Judge:** single reference-grounded quality rubric (the truth set is known, so the judge scores
against it on accuracy / coverage / citations / freshness). n = 6 seeds per method.

This is the first composition-level frontier the framework has produced, and the controlled,
judged E2E of the synthesis compositions.

## Result

| method | topology | quality (μ±σ) | $/run | q/$ | frontier |
|---|---|---|---|---|---|
| **synthesize-brief** | single shot (1 call) | **0.875 ± 0.060** | **$0.00361** | **242.2** | Pareto · **q/$ winner** |
| synthesize-reflect | draft → reviewer (2 calls) | 0.848 ± 0.092 | $0.00817 | 103.9 | **dominated** |
| synthesize-best-of-n | 3 drafts → rerank (4 calls) | 0.895 ± 0.035 | $0.01539 | 58.2 | Pareto (max quality) |

Pareto set = {synthesize-brief, synthesize-best-of-n}. `quality_per_cost` winner =
**synthesize-brief**.

## What the frontier says

1. **Reflection is strictly dominated here.** synthesize-reflect cost 2.3× the baseline and
   scored *lower* (0.848 vs 0.875). A fresh reviewer over an already-good draft mostly trimmed
   substance (coverage 0.83 vs 0.89) without adding cited facts — on a clean from-claims synthesis
   there is little for it to fix, so its only net effect is risk. It is not on the frontier.
2. **Best-of-3 buys +0.020 quality for 4.3× the cost.** The lift (0.895 vs 0.875) is inside one
   single-shot σ and comes almost entirely from the citations axis (0.955 vs 0.853 — the reranker
   reliably prefers the better-cited candidate). Real but marginal; only worth it when citation
   discipline dominates the objective and dollars are not the constraint.
3. **For quality-per-dollar, single-shot wins by 2.3–4.2×.** synthesize-brief already clears the
   competence bar on this contract; the extra topologies pay in dollars for either nothing
   (reflect) or a marginal, variance-sized gain (best-of-n).

## Δ_predicted — topology operators vs measurement

The `predict()` operators (src/core/prediction.ts) were checked against the measured composites.
Both behaved as the operator model predicts — directionally, and on variance, near-exactly:

- **seq (synthesize-reflect = synth ∘ reflect).** seq multiplies child competences
  (μ = μ_synth · μ_reflect), so with reflect's μ < 1 the model predicts the composite can only
  fall **at or below** single-shot. Measured: 0.848 < 0.875 — **confirmed**. (Raw atom-rubric
  prediction 1.00 · 0.917 = 0.917 is on a different, pass/fail rubric scale than this continuous
  judge, so only the *direction* is comparable, not the absolute.)
- **fanout variance (synthesize-best-of-n).** fanout predicts σ shrinks by √n. Single-shot
  σ = 0.0599 → predicted best-of-3 σ = 0.0599/√3 = **0.0346**. Measured σ = **0.0345**.
  Near-exact. The rerank step then predicts μ ≥ single-shot mean (it picks the best of 3);
  measured 0.895 > 0.875 — **confirmed**.

The variance match is the strongest single validation of the operator model to date: the fanout
σ/√n law reproduced the measured spread to three decimals on real judged data.

## Caveats / next coverage

- Single judge per output. The reference-grounded rubric holds σ low (0.035–0.092), but a 2–3
  judge panel with agreement reporting would tighten the reflect vs baseline call (their CIs
  overlap — reflect's loss is directional, not yet significant at n=6).
- One task. The fixture is a single research question; a second, harder task (more refuted/
  conflicting claims, distractor citations) would test whether reflection ever earns its cost.
- Best-of-n's edge is citation-bound. A rubric that weights citation precision/recall higher would
  move the frontier toward best-of-n; the current holistic `overall` does not.

## Artifacts

- `composition-profile.json` — schema-validated frontier (via `dist/compose-eval/cli.js`)
- `winner.json` — frontier winner + Pareto/dominated split
- `profile-input.json` — MethodResult[] fed to the CLI
- `raw-records.json` — all 18 runs: final briefs, per-axis judge subscores, per-step token/$ costs
- ledger: 3 `composition-frontier` rows appended to `ledger/sweeps.jsonl`
