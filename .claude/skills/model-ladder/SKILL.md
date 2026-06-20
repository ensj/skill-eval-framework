---
name: model-ladder
description: >
  Find the cheapest model tier where an atomic skill "lives" in skill-eval-framework. Use when asked to
  "run the model ladder", "find the cheapest model for <skill>", or "graduate <skill> across models".
  Climbs haiku -> sonnet -> opus, running the variant sweep at each tier, and stops at the first tier with
  a stable winner whose mean >= the success bar. Writes src/skills/<skill>/model-profile.json.
---

# model-ladder

## Preconditions
- `npm run build` has emitted `patterns/eval-sweep.js`, `schemas/<skill>.schema.json`, and the ladder CLI
  bundle `dist/ladder/cli.js` (gitignored; rebuild as needed).

## Steps
1. Resolve `<skill_id>`. Defaults: `success_bar=0.9`, `variance_ceiling=0.15`, tiers `[haiku, sonnet, opus]`.
2. Climb the tiers, cheapest first. Maintain a `rungs` list. For each `<tier>`:
   a. Run the variant sweep on `<skill_id>` with `args.model = <tier>`: assemble `args` exactly as in the
      `eval-sweep` skill (steps 1-3), but add `"model": "<tier>"`, and use a per-tier `run_dir`
      `results/<run-id>-<tier>`. Invoke the `Workflow` tool on `patterns/eval-sweep.js`.
   b. From the returned `{leaderboard, winner}`, append `{ "model": "<tier>", "leaderboard": <leaderboard>,
      "winner": <winner> }` to `rungs`. The adaptive sweep's `winner` is a v2 WinnerRecord: the winning
      variant's mean is its `score` field, and it carries an `outcome`.
   c. The tier is **sufficient** iff `winner` is non-null AND `winner.score >= success_bar` AND
      `winner.outcome` is `"winner"` or `"tie"`. An `underpowered` or `inconclusive_saturated` record
      never graduates a tier, even above the bar. (The ladder CLI applies the same rule: it reads
      `score ?? mean` — legacy v1 rungs with `mean` and no `outcome` are still honored.) If sufficient,
      STOP climbing (escalate-and-stop) — do not run the more expensive tiers.
3. Build the profile. Write `{ "skill_id": "<skill_id>", "success_bar": <bar>, "variance_ceiling": <ceiling>,
   "rungs": <rungs> }` to a temp file, then run:
   `node dist/ladder/cli.js <temp.json> > /tmp/model-profile.json && mv /tmp/model-profile.json src/skills/<skill_id>/model-profile.json`
   (Never redirect straight into the destination — `>` truncates it before the CLI validates, leaving a
   0-byte file on failure.) The CLI computes each rung's record, sets `lives_at` to the cheapest
   sufficient tier (or null), and validates the output against `src/core/model-profile.ts`
   `parseModelProfile`.
4. Show the user `lives_at` and the per-tier `(model, winner, winner_mean, sufficient)` lines.
