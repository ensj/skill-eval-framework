---
name: run-composition
description: >
  Run a typed composition end-to-end in skill-eval-framework and report Δ_predicted. Use when asked
  to "run a composition", "measure <composition>", or "check the composition prediction". Resolves each
  step's frozen winner, runs the emitted patterns/<name>.js over the composition's eval cases × seeds,
  scores the final artifact, and compares the measured mean to the product of the step winner means.
---

# run-composition

## Preconditions
- `npm run build` has emitted `patterns/<name>.js` for the composition and `schemas/<skillId>.schema.json` per step skill.
- The scorer bundle exists: `npx esbuild src/scorer/cli.ts --bundle --platform=node --format=esm --outfile=dist/scorer/cli.js` (gitignored; rebuild as needed).
- Each step skill has a frozen `src/skills/<skillId>/winner.json` **with `grade: "calibrated"`**. If any step
  has ANY other grade (`discriminating`, `rejected`, `saturated`, or `underpowered`), STOP: Δ_predicted is
  vacuous on saturated atoms (∏ of means at 1.0 is pinned at 1.0 and the prediction cannot fail). Report the
  uncalibrated steps instead of running.

## Steps
1. Resolve the composition `<name>` and read `src/compositions/<name>/composition.ts` for each step's `alias` -> `skillId` (the emitted `patterns/<name>.js` also references `A.skills[<alias>]`).
2. For each step, load its winner: `src/skills/<skillId>/winner.json` -> `<variant>`; prompt = `src/skills/<skillId>/variants/<variant>.md`; schema = parsed `schemas/<skillId>.schema.json`.
3. Build `skills = { <alias>: { prompt, schema }, ... }` keyed by composition alias.
4. For each composition eval case in `src/compositions/<name>/evals/<case>/` x `seeds` (default 2):
   - `args = { input: <case input.json>, skills }`.
   - Invoke the Workflow tool `{ scriptPath: "patterns/<name>.js", args }` (resolves relative to `skill-eval-framework/`, or pass an absolute path). It runs the composition and RETURNS the final step's structured output.
   - Materialize that returned object as the final artifact, e.g. write it to `results/<run-id>/<case>/<seed>/schema.json`.
   - Score it: `node dist/scorer/cli.js <that dir> <ABS path to the case's assertions.yaml>`; take `scorer.score`.
5. Aggregate measured mean (mu) and stdev (sigma) over all (case x seed) scores.
6. Compute `mu_pred = product of the step winner means` (each `winner.json.score`) and `delta_predicted = mu - mu_pred`. Flag `composite_variance_violated?` when sigma > the composite ceiling (0.20).
7. Write `results/<run-id>/report.md`: measured mu/sigma, mu_pred, delta_predicted, the composite-variance
   check, and the per-(case,seed) rows. The prediction "holds" within tolerance (`|delta_predicted| < 0.10`)
   only counts as a genuine confirmation when **every step skill is `calibrated`** (winner mean < 1). If any
   step winner mean is 1.0, state explicitly that Δ_predicted ≈ 0 is forced by construction, not measured —
   it is a pipeline-wiring proof, not a behavioral confirmation.

8. Record the residual so the prediction model accumulates falsifiable data:
   `npx tsx src/compose-eval/record-prediction-cli.ts <name> <run-id> <mu_pred> <mu>`.
   Show the printed running-bias line. If it reports BIASED, say so explicitly in the report —
   that is the signal to revisit the ∏-of-means model (e.g. the deferred fanin min-input term).

## Notes
- The emitted composition JS receives each step's prompt+schema via `args.skills[alias]` (data, not baked in) and applies the typed input-mappers inlined at build; `tsc` proved the wiring before emit.
- This typed run is the DISPATCH execution model (one subagent per step, `parallel()` per fan-out item) — the right tool for *measuring* a composition (per-step scores, Δ_predicted) and for tier-assembled compositions (heterogeneous per-step models inline can't honor). But it is NOT how a packaged skill is meant to be *executed*: `compose-exec/REPORT.md` shows that for synthesis-shaped compositions inline (one context) beats dispatch on quality and cost when the work fits one context. Measure with dispatch; ship/run inline (see the packaged skill's `## Execution`).
- Scoring uses the deterministic scorer CLI; the composition's final artifact is the last step's output (here, the designed JSON schema).
