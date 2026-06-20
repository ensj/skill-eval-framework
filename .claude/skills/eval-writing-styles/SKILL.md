---
name: eval-writing-styles
description: >
  Test writing styles (caveman/terse/formal/bullet) as an eval axis in skill-eval-framework. Use when
  asked to "test writing styles", "try caveman mode", or "see which style measures up". Rewrites a base
  prompt into each style, sweeps them over shared cases via patterns/eval-sweep.js, joins quality with a
  token cost axis, and reports a Pareto frontier over quality x tokens.
---

# eval-writing-styles

## Preconditions
- From `skill-eval-framework/`, run `npm run build` (emits `patterns/restyle.js`, `patterns/eval-sweep.js`,
  `schemas/<skill>.schema.json`, and the `dist/.../cli.js` bundles including `dist/styles/variants.js`,
  `dist/styles/cost-join.js`, `dist/scorer/cli.js`, `dist/compose-eval/cli.js`).

## Inputs
- `<base_prompt_file>` — the prompt to style (e.g. `src/skills/classify-text/variants/v1-baseline.md`).
- `<skill_id>` — the skill whose `evals/` and output schema drive scoring (e.g. `classify-text`).
- `styles` — default: all of `src/styles/index.ts` (`baseline, caveman, terse, formal, bullet`).
- `seed_batch` (default 5), `n_max` (default 50), `variance_ceiling` (default 0.15). The adaptive sweep
  ignores a `seeds` arg — do not pass one.

## Steps
1. Resolve inputs. `run_dir = results/<ISO-timestamp>-styles-<skill_id>` (create it). `repo_dir` =
   absolute path to the Claude-Labs repo root. Read the style list from `src/styles/index.ts`
   (each entry's `id`, `direction`, `instruction`).
2. **Restyle (prompt-side).** Invoke the `Workflow` tool with `{ scriptPath: "patterns/restyle.js",
   args: { base_prompt: <contents of base_prompt_file>, styles: <full style list>, run_dir } }`.
   It writes `<run_dir>/<id>/prompt.txt` for every prompt-side, non-baseline style.
3. **Assemble variants.** Write a config JSON `{ base_prompt, run_dir, styles }` and run
   `node dist/styles/variants.js <config.json>`. Capture its stdout `{ variants: [{id, prompt}] }`.
   (This also freezes baseline + output-side `prompt.txt` files.)
4. **Sweep.** Invoke the `Workflow` tool with `{ scriptPath: "patterns/eval-sweep.js", args }` where
   `args = { skill_id, output_schema: <parsed schemas/<skill_id>.schema.json>, variants: <from step 3>,
   cases: <for each evals/<case>/: {id, input: <input.json>, assertions_path: <ABS path to assertions.yaml>}>,
   seed_batch, n_max, variance_ceiling, run_dir, repo_dir }`. Keep the returned `leaderboard` and
   `n_final`.
5. **Cost-join.** Write a config JSON `{ styles: [{id, direction}], leaderboard: <from step 4>, run_dir,
   artifact_name: <the skill's artifact, e.g. "classification.json">, cases: [<case ids>], seeds }` and run
   `node dist/styles/cost-join.js <config.json>`. Capture the `MethodResult[]` stdout.
   **`seeds` here is the sweep's final per-case seed count, derived from step 4's return:
   `seeds = n_final / <number of cases>`** — the adaptive sweep decides how many seeds it ran, so
   hardcoding the requested batch size would miscount artifacts and silently bias the token costs.
   (`n_final` is the WINNER variant's row count — hardening-3 — so this division yields per-case
   seeds for one variant, which is exactly the per-method denominator the cost join needs.)
6. **Frontier.** Write `{ contract_id: "styles-<skill_id>", effectiveness_fn: "quality_per_cost",
   methods: <from step 5> }` and run `node dist/compose-eval/cli.js <input.json>`. The output
   `CompositionProfile` has `pareto[]` and `winner`.
7. **Report.** Write `<run_dir>/report.md`: a table of (style, direction, quality_mean, cost_tokens),
   the Pareto set, the `quality_per_cost` winner, and **tokens saved vs. baseline** (baseline
   `cost_tokens` − each style's `cost_tokens`). State plainly which styles dominate baseline (>= quality,
   <= tokens) and which lose quality for their savings.
8. Show the report path, the Pareto set, and the winner to the user.
