---
name: tier-ladder
description: >
  Find the cheapest model tier that ties the top tier (opus) for one atomic skill in
  skill-eval-framework, on a non-saturated eval. Use when asked to "run the tier ladder",
  "can <skill> be downgraded", or "certify <skill> for a cheaper model". Runs the frozen
  winning prompt across tiers via patterns/tier-ladder.js and writes a tier-profile.
---

# tier-ladder

## Preconditions
- From `skill-eval-framework/`, build the scorer bundle: `npx esbuild src/scorer/cli.ts --bundle --platform=node --format=esm --outfile=dist/scorer/cli.js`
- `npm run build` has emitted `patterns/tier-ladder.js` and `schemas/<skill>.schema.json`.

## Steps
1. Resolve `<skill_id>` and read `src/skills/<skill_id>/winner.json` to get the frozen winning
   `variant`. The prompt is the contents of `src/skills/<skill_id>/variants/<variant>.md`.
   Defaults: `tiers=["haiku","sonnet","opus"]`, `seed_batch=3`, `n_max=30`, `epsilon=0.05`,
   `bootstrap={B:2000,seed:12345,alpha:0.05}`.
2. Build `args`:
   - `output_schema` = parsed JSON of `schemas/<skill_id>.schema.json`.
   - `prompt` = the variant `.md` contents; `variant` = the variant id.
   - `cases` = for each `evals/<case>/`: `{id, input:<input.json>, assertions_path:"<ABS path to assertions.yaml>"}`.
   - `run_dir` = `results/<ISO-timestamp>-<skill_id>-tier-ladder` (create it).
   - `repo_dir` = absolute path to the Claude-Labs repo root.
   - `tiers`, `seed_batch`, `n_max`, `epsilon`, `bootstrap`, `frozen_at` (today's date).
   - `blind_salt` = a fresh random nonce (e.g. 8+ hex chars you generate, NOT derived from the
     timestamp — `run_dir` embeds the timestamp and is judge-visible in the artifact path, which
     would make the blinded hashes brute-forceable). Never echo the salt into judge-visible text.
   - `judge_model` (default `claude-sonnet-4-6`) — pins the Score-phase agent so tier judging never
     silently runs on the session default.
3. **Set a `+Nk` token budget for the turn** (e.g. `+300k`) so the loop can scale n, then invoke the
   `Workflow` tool with `{ scriptPath: "patterns/tier-ladder.js", args }` (an absolute path also works).
4. **Reconcile (provenance gate).** Write the returned `rows` array verbatim to
   `results/<run-id>/rows.json`, then run
   `node dist/sweep/reconcile-cli.js results/<run-id>/rows.json` (rebuild via `npm run build` if
   dist/ is missing). Exit 0 is required. On exit 1, the relayed scores could not be reproduced
   from disk: write NO tier-profile; show the mismatch list and stop.
5. From the returned `{skillId, variant, top_tier, status, certified_tier, perTier, rows, n_final, frozen_at}`,
   write `src/skills/<skill_id>/tier-profile.json` — all fields EXCEPT `rows` (rows are reconcile
   provenance, per-tuple with absolute paths; they do not belong in the committed profile) —
   validate it parses with `src/core/tier-profile.ts` `parseTierProfile`. The three statuses:
   - `certified` — `certified_tier` is the cheapest tier that ties opus. Safe to delegate this step there.
   - `top_only` — no cheaper tier ties; the step genuinely needs opus.
   - `uncertified_saturated` — opus saturated; the eval can't tell tiers apart. **Harden the cases** and re-run.
6. Write `results/<run-id>/report.md`: the status line, the `perTier` table (tier, mean, n, ci_vs_top, outcome),
   and — for `uncertified_saturated` — which cases are at ceiling (so they can be hardened).
7. Show the report path and the status line (`status`, `certified_tier`, `n_final`) to the user.
