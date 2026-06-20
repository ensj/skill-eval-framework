---
name: test-packaged-skills
description: >
  End-to-end test packaged composition skills under packaged/*. Structural mode validates each file is
  well-formed (cheap, no agents); live mode follows each skill's prose on its embedded eval cases, scores
  the artifact, and checks assertions + the stamped quality bar. Use when asked to "test the packaged
  skills", "run the E2E across the md files", or "validate packaged/<name>".
---

# test-packaged-skills

## Preconditions
- From `skill-eval-framework/`. Run `npm run build` (emits `dist/e2e/cli.js`, `dist/scorer/cli.js`,
  `patterns/test-packaged.js`, `patterns/test-packaged-dispatch.js`).

## Structural mode (default, no agents)
1. Run: `node dist/e2e/cli.js --validate`. It prints `OK`/`FAIL` per `packaged/*/SKILL.md` and exits
   non-zero if any fail. Report the result.

## Execution model
Live mode runs each packaged skill **the way it ships — dispatch**: one subagent per step on its `_Model:_`
model, via `patterns/test-packaged-dispatch.js`. This is the canonical execution: **tested == shipped ==
measured**. It is the only execution that honors per-step models and keeps the shipped artifact equal to what
was measured (Δ_predicted + per-step winners).

The inline runner (`patterns/test-packaged.js`) is retained for **explicitly** validating a single-model
skill's inline opt-in — use it only when asked. `compose-exec/REPORT.md` shows that for a uniform synthesis
skill that fits one context, inline can match dispatch quality at lower cost; the opt-in runner is what
validates that claim for a specific skill.

## Live mode (spends agents — only when asked for "live" / "full E2E")
For each target packaged skill `<name>` (all of `packaged/*`, or a named subset):
1. Parse it: `node dist/e2e/cli.js --json packaged/<name>/SKILL.md`. This yields
   `{ name, description, procedure, selfTest: { bar, rubric, cases } }`.
2. Pick `seeds` (default 2). Choose `run_dir = results/<ISO-timestamp>-<name>` and create it.
3. For EACH case in `selfTest.cases`: write `cases[i].assertions_yaml` verbatim to
   `<run_dir>/<case.id>/assertions.yaml` (create the dir). Record its ABSOLUTE path as `assertions_path`.
4. Build `args`:
   - `name` = `selfTest`'s skill name; `procedure` = the parsed `procedure`; `rubric` = `selfTest.rubric`;
     `bar` = `selfTest.bar`.
   - `steps` = parse the packaged skill with `node dist/e2e/cli.js --json packaged/<name>/SKILL.md` and pass
     its `steps` array as `args.steps` — the dispatch runner iterates `A.steps` (one subagent per step on its
     `_Model:_` model); `procedure` is no longer needed by the dispatch runner, though leaving it in args is
     harmless.
   - `cases` = for each case: `{ id: <case.id>, input: <case.input>, assertions_path: "<ABS path from step 3>" }`.
   - `seeds`; `run_dir`; `repo_dir` = absolute path to the Claude-Labs repo root.
5. Invoke the `Workflow` tool with `{ scriptPath: "patterns/test-packaged-dispatch.js", args }` (scriptPath
   resolves relative to `skill-eval-framework/`; an absolute path also works).
6. From the returned `{ name, skill_pass, mean_quality, bar, rows, failed, failures }` — the dispatch runner
   also returns `mode: 'dispatch'` (a tuple whose scorer output is missing or malformed counts as a failure —
   excluded from quality, listed in `failures`, and forces `skill_pass: false`; it is never scored 0) — write
   `<run_dir>/report.md` (per-case pass/quality table + the overall `skill_pass`) and show the user the
   verdict: PASS if `skill_pass` is true, else FAIL with the failing cases.
