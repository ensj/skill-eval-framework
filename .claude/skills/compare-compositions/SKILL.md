---
name: compare-compositions
description: >
  Compare composition methods (different topologies over the same atoms) on a quality×cost frontier in
  skill-eval-framework. Use when asked to "compare composition methods", "deep vs wide research", or
  "which composition is most effective". Runs each method over a shared task set × seeds, judges each
  output against the contract rubric (llm_judge), captures cost, and writes composition-profile.json.
---

# compare-compositions

## Preconditions
- `npm run build` has emitted `patterns/<method>.js` for each method and the compose-eval CLI bundle
  `dist/compose-eval/cli.js` (gitignored; rebuild as needed). Each method step's `winner.json` must exist
  (run `/eval-sweep` per atom first) so `run-composition` can resolve prompts.

## Inputs
- A composition contract (e.g. `src/compositions/research/contract.ts` -> `research`): its `output` schema
  and `rubric`.
- The method library: the composition names to compare (e.g. `research-orchestration` = wide-fanout,
  `research-lean-linear` = lean-linear), each with taxonomy `tags`.
- A shared task set: N inputs satisfying the contract `input` (e.g. research questions + `today`).
- `seeds` (default 3), `effectiveness_fn` (default `quality_at_budget`), `budget_tokens` (default: the
  median method cost, or a value you choose).

## Steps
1. For each `method x task x seed`:
   a. Run the method end-to-end via the `run-composition` skill on `patterns/<method>.js` with the task as
      `input`. Materialize the final output (the brief). Record the run's **cost**: `agents` and
      `subagent_tokens` from the Workflow run's usage.
   b. **Judge** the output: dispatch one judge agent (model: claude-sonnet-4-6) with the contract `rubric`
      and the brief, requiring structured output matching `src/core/composition-profile.ts`
      `qualityScoreSchema` ({subscores{accuracy,coverage,citations,freshness}, justification}).
      Parse the judge's JSON through `parseQualityScore` — it computes `overall` IN THE HARNESS as the
      unweighted mean `(accuracy+coverage+citations+freshness)/4`. Never accept a judge-computed overall:
      per brief-metrics.ts grounding, the LLM must not do numeric aggregation (+39.6% agreement).
      Take the harness-computed `overall` as the tuple's quality in [0,1].
      COMPARABILITY: profiles written before hardening-3 carry judge-computed `quality_mean`
      (observed ~0.10 harsher than the subscore mean on lean-linear). Do not cross-compare old
      and new profiles directly — re-run all methods under the new derivation first.
2. Aggregate per method over its (task x seed) tuples: `quality_mean`, `quality_stdev`, `cost_agents`
   (mean), `cost_tokens` (mean), `runs`. Assemble a `MethodResult` per method (include its `tags`).
3. Build the profile: write `{ contract_id, effectiveness_fn, budget_tokens, methods: [<MethodResult>...] }`
   to a temp file and run:
   `node dist/compose-eval/cli.js <temp.json> > /tmp/composition-profile.json && mv /tmp/composition-profile.json src/compositions/<contract>/composition-profile.json`
   (Never redirect straight into the destination — `>` truncates it before the CLI validates, leaving a
   0-byte file on failure.) The CLI computes the Pareto set + winner (validated by
   `parseCompositionProfile`).
4. Show the user the frontier: per method `(quality_mean +/- stdev, cost_tokens, on-pareto?)`, the
   `winner`, and the Pareto set.

## Notes
- The judge is an LLM, so quality carries variance - that is why seeds matter; report `quality_stdev`.
- Cost is per-run measured (fanout breadth depends on #sources), aggregated to a mean per method.
- This is the multi-method generalization of `run-composition`; Delta_predicted (single-method) still applies.
