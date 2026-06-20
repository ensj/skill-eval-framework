---
name: eval-sweep
description: >
  Run a Layer-1 variant sweep on one atomic skill in skill-eval-framework. Use when asked to
  "run an eval sweep", "A/B the variants", "measure <skill> variants", or "re-grade <skill>". Runs
  adaptive budget-driven seed rounds via the frozen patterns/eval-sweep.js, scoring variants × cases ×
  seed-batches until a precision-width rule decides a 4-state outcome, then writes a report + winner.
---

# eval-sweep

## Preconditions
- From `skill-eval-framework/`, build the scorer CLI bundle (it is gitignored; rebuild as needed):
  `npx esbuild src/scorer/cli.ts --bundle --platform=node --format=esm --outfile=dist/scorer/cli.js`
- `npm run build` has emitted `patterns/eval-sweep.js` and `schemas/<skill>.schema.json`.

## Steps
1. Resolve `<skill_id>` and its dir `src/skills/<skill_id>/`. Defaults: `variants=all`, `cases=all`,
   `seed_batch=5`, `epsilon=0.05`, `n_max=50`, `bootstrap={B:2000,seed:12345,alpha:0.05}`,
   `variance_ceiling=0.15`, `judge_model=claude-sonnet-4-6`. Running this skill IS the `regrade`
   path: a re-run produces a fresh v2 verdict for the skill.
2. Build `args`:
   - `output_schema` = parsed JSON of `schemas/<skill_id>.schema.json`.
   - `variants` = for each `variants/<id>.md`: `{id, prompt: <file contents>}`.
   - `cases` = for each `evals/<case>/`: `{id, input: <input.json>, assertions_path: "<ABS path to that case's assertions.yaml>"}`.
   - `run_dir` = `results/<ISO-timestamp>-<skill_id>` (create it).
   - `repo_dir` = absolute path to the Claude-Labs repo root.
   - `seed_batch`, `epsilon`, `n_max`, `bootstrap`, `variance_ceiling`.
   - `model`, `run_id`, `frozen_at` — passed through; the workflow reads `A.model`/`A.run_id`/`A.frozen_at`
     and stamps `reference_model` from `model`.
   - `judge_model` — pass through (default per step 1); pins the Score-phase agent so judging never
     silently runs on the session default.
   - `blind_salt` = a fresh random nonce (e.g. 8+ hex chars you generate, NOT derived from the
     timestamp — `run_dir` embeds the timestamp and is judge-visible in the artifact path, which
     would make the blinded hashes brute-forceable). Never echo the salt into judge-visible text.
3. Invoke the `Workflow` tool with `{ scriptPath: "patterns/eval-sweep.js", args }`. (scriptPath resolves
   relative to the `skill-eval-framework/` directory — do NOT prefix with `skill-eval-framework/`; an
   absolute path also works.) **Set a token budget for the turn** (e.g. `+300k`) so the adaptive round
   loop has room to add seed batches and scale n until it decides.
4. **Reconcile (provenance gate).** Write the returned `rows` array verbatim to
   `results/<run-id>/rows.json`, then run
   `node dist/sweep/reconcile-cli.js results/<run-id>/rows.json` (rebuild via `npm run build` if
   dist/ is missing). Exit 0 is required. On exit 1, the relayed scores could not be reproduced
   from disk: write NO winner.json and NO ledger rows; show the mismatch list and stop.
5. From the returned `{leaderboard, rows, outcome, ci, perCaseInfo, n_final, n_total, winner, grade,
   discrimination, verdict_schema}`, write `results/<run-id>/report.md`: leaderboard table, winner line,
   per-case breakdown, high-variance cases (σ > 2×ceiling), and a **Verdict** section stating the
   4-state `outcome`, the bootstrap `ci` (`[lo, hi]`, halfWidth), `n_final` (winner-variant tuples graded; `n_total` is the all-variant count),
   `discrimination` (D), and the per-case floor/ceiling/discriminating table from `perCaseInfo`. The
   four outcomes:
   - `winner` — top variant's CI excludes 0; a real verdict. `grade` is `calibrated` (μ* ≤ 0.85) or
     `discriminating` (μ* > 0.85). A/B-usable and valid for Δ_predicted.
   - `tie` — top and runner-up are confidently within `epsilon`; `grade` is `discriminating`.
   - `inconclusive_saturated` — 0 discriminating cases (all ceiling/floor); the eval saturated. **Harden
     the cases** and re-run. `grade` is `saturated`.
   - `underpowered` — budget/`n_max` exhausted before the rule could decide. **Raise the budget or
     `n_max`** and re-run. `grade` is `underpowered`.
6. Write `src/skills/<skill_id>/winner.json` **only when** `outcome` is `winner` or `tie`. Copy the
   workflow's `winner` record verbatim — it is already a valid v2 record (`verdict_schema: 2`, carrying
   `outcome`, `ci`, `n_final`) validated by `src/core/grade.ts` `parseWinnerRecord`. `score` is the
   winning variant's mean (μ*); there is no separate `winner_mean` field. For
   `inconclusive_saturated`/`underpowered`, write NO `winner.json` (grade is `saturated`/`underpowered`).
7. Append the full leaderboard to the sweep ledger so strategy effects can be harvested later. For EACH
   variant in `leaderboard`, append one JSON line to `ledger/sweeps.jsonl` (create the file if absent):
   `{"run_id": "<run_id>", "skill": "<skill_id>", "model": "<model_family>", "variant": "<entry.variant>",
   "mean": <entry.mean>, "stdev": <entry.stdev>, "runs": <entry.runs>, "frozen_at": "<frozen_at>"}`. One
   line per variant (not just the winner). `<model_family>` is the SHORT family of `reference_model`
   (`claude-opus-*` → `opus`, `claude-sonnet-*` → `sonnet`, `claude-haiku-*` → `haiku`) so rows pool with
   the seeded ledger and across runs; `run_id` and `frozen_at` are the same values you wrote in step 6.
   Each row must validate against `src/core/strategy-records.ts` `ledgerRowSchema`.
8. Show the report path and the verdict line (`outcome`, `ci`, `n_final`) to the user.
