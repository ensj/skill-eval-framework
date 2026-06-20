---
name: assemble-tier
description: >
  Assemble the cheapest model-heterogeneous version of a composition in skill-eval-framework that ties
  the all-opus composition end-to-end, escalating steps on compounding loss. Use when asked to "tier a
  composition", "assemble the cheapest <composition>", or "downgrade <composition> safely". Consumes SP1
  tier-profiles and writes a composition-tier-profile.
---

# assemble-tier

## Preconditions
- `npm run build` has emitted `patterns/<composition>.js` and `dist/compose-eval/tier-assemble-cli.js`.
- Scorer bundle: `npx esbuild src/scorer/cli.ts --bundle --platform=node --format=esm --outfile=dist/scorer/cli.js`.
- Each step skill has a frozen `winner.json` and a `tier-profile.json` (from the `tier-ladder` skill, SP1).
  A step with no `tier-profile.json` is treated as opus (warn).

## Steps
1. Read `src/compositions/<name>/composition.ts` for the step aliases→skillIds. For each step, load its
   frozen prompt+schema (`winner.json` → variant `.md`, `schemas/<skillId>.schema.json`) and its
   `src/skills/<skillId>/tier-profile.json` (lite view: `status`, `certified_tier`, `perTier[].ci_vs_top`).
   Defaults: `tiers=["haiku","sonnet","opus"]`, `seeds=3`, `epsilon=0.05`. Set a `+Nk` budget for the turn.
2. **All-opus reference (run once):** for each composition eval case in `src/compositions/<name>/evals/<case>/`
   × `seeds`: build `skills = { <alias>: { prompt, schema, model: "opus" } }`; invoke the `Workflow` tool
   `{ scriptPath: "patterns/<name>.js", args: { input: <case input.json>, skills } }`; it returns the final
   step output. Write it to `results/<run-id>/all_opus/<case>/<seed>/schema.json` and score:
   `node dist/scorer/cli.js <that dir> <ABS assertions.yaml>` → `scorer.score`. Collect
   `allOpusRows = [{case, seed, score}, ...]`.
3. **Floor assignment:** call `assembleDecision` is not needed yet — compute the floor with the CLI's
   sibling `floorAssignment` by running a tiny `npx tsx -e` that imports `src/compose-eval/tier-assemble.ts`
   `floorAssignment(aliases, profiles, tiers)`. This is the starting heterogeneous assignment.
4. **Verify-escalate loop** (current assignment starts at the floor):
   a. Run the heterogeneous composition like step 2 but with `model` per `assignment[alias]`; score →
      `heteroRows`.
   b. Write `/tmp/assemble-input.json = { allOpusRows, heteroRows, assignment, profiles, tiers, epsilon,
      target?, force_final }` (`force_final=true` once you have run `seeds` + one top-up round).
   c. `node dist/compose-eval/tier-assemble-cli.js /tmp/assemble-input.json` → a `Decision`.
      - `need_seeds` → run one more seed round (step 4a) and re-run the CLI with `force_final=true`.
      - `escalate` → set `assignment = Decision.nextAssignment`, append `Decision.escalation` to the
        escalation trace, clear `heteroRows`, go to 4a.
      - `ship` → done; the final `assignment` and `Decision.status` are the result.
      - `stop` (`best_insufficient`) → done; record it.
5. Write `src/compositions/<name>/composition-tier-profile.json` = `{ composition, assignment, status,
   e2e: Decision.e2e, escalations, n_final: cases×seeds×rounds, frozen_at }` and validate it parses with
   `src/core/composition-tier-profile.ts` `parseCompositionTierProfile`.
6. Write `results/<run-id>/report.md`: the final assignment table (step → tier), status, e2e CI
   (allOpusMean vs heteroMean), and the escalation trace. Show the assignment + status to the user.

## Notes
- The all-opus reference is measured ONCE (step 2) and reused across all escalation rounds — only the
  heterogeneous side re-runs. This is what keeps the cost bounded.
- `underpowered`/`escalate` never ships a quality loss on doubt; the loop is monotonic toward all-opus.
