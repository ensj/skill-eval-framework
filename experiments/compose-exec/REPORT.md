# Execution-model investigation: should a packaged composition deploy subagents directly?

**Question.** A composition packaged into one portable `SKILL.md` is pure prose. Its executor can either
follow the whole procedure in **one context** (INLINE) or **dispatch a subagent per step / per fan-out
item** (DISPATCH, the superpowers `dispatching-parallel-agents` / `subagent-driven-development` pattern —
"each unit in a fresh isolated context you construct exactly"). The framework already embodies both: the
typed composition run (`patterns/<name>.js`, used by `run-composition`) dispatches; the packaged-prose run
(`patterns/test-packaged.js`) is inline. The user's hypothesis: *you can deploy subagents directly* — and
the implicit question, *does it help?*

**Method.** `compose-exec/xm.js` runs both arms over a FIXED corpus (stubbed search removes web-luck), with
identical step prompts, the same blind 4-axis corpus-grounded judge (`corpus-grounded-v1`, shared with the
h2h investigation), the same deterministic ground-truth metrics (coverage / false-refutation / falsehood on
structured verdicts), and per-arm cost (token-priced) + agent count. DISPATCH == the research-orchestration
topology (plan → distill-fanout → verify-fanout → brief, one subagent each). INLINE == one agent given the
same four-stage procedure + corpus, returning the brief + its supported/refuted claim sets. The ONLY variable
is execution topology. Paired bootstrap (`compose-exec/xa.mjs`) on (run, seed) pairs.

## Headline

**INLINE beats DISPATCH on quality AND cost at every scale that fits one context, and the gap WIDENS with
corpus size, source noise, and weaker models.** Deploying subagents is a capacity / parallelism / tool-routing
trade — **not a quality move** — for synthesis-shaped compositions.

**Pooled across 22 paired runs / 11 configs / 3 domains / 2 model tiers (`compose-exec/pooled.mjs`):**
INLINE wins **18/22** paired runs (dispatch 2, ties 2); two-sided binomial sign test **p = 0.0004**. Pooled
mean quality inline **0.974** vs dispatch **0.901**; dispatch costs **8.1×** more. The effect's external
validity comes from replication across independent configs, not from seeds within one.

| loop | regime | dispatch q | inline q | Δq (95% CI) | cost× | q/$ d→i |
|------|--------|-----------|----------|-------------|-------|---------|
| 1 | EU AI Act, 5 short src, sonnet | 0.994 | 1.000 | −0.006 [−0.012, 0.000] ~tie | 4.3× | 14→59 |
| 2 | MDPF, 24 short src, sonnet (verify cap@16) | 0.834 | 0.970 | −0.136 [−0.178, −0.095] | 6.6× | 3→23 |
| 3 | MDPF, 24 short src, sonnet (UNcapped) | 0.923 | 0.946 | −0.024 [−0.032, −0.015] | 16.9× | 1→25 |
| 4 | MDPF, 24 **long** src ~700w, sonnet | 0.846 | 0.950 | −0.104 [−0.165, −0.043] | 7.9× | 1→6 |
| 5 | MDPF, 24 long src, **haiku** | 0.720 | 0.959 | −0.239 [−0.290, −0.187] | 9.6× | 2→20 |
| 7 | EU AI Act, 5 **long** src ~980w, sonnet | 0.921 | 0.959 | −0.037 | 2.7× | 7→21 |

(Loop 8, opus on EU-long, aborted on a session usage limit — no data point.)

## Mechanism (why isolation hurts here)

Both arms pass the deterministic ground-truth everywhere (coverage 1, false-refutation 0, falsehood 0 in
every scored loop) — DISPATCH never gets the hard facts *wrong*. The judge gap is entirely **completeness +
freshness**, and it has three compounding causes, all properties of dispatch's reshape-between-steps design:

1. **Reshaping caps truncate.** The verify fan-out was capped at 16 claims (built for ~5 sources). At 24
   sources the brief synthesized from a truncated claim set → coverage 0.62. Uncapping recovered most of it
   (→0.82) but cost 17× and 69 agents (loop 3).
2. **Flattened synthesis loses nuance.** The brief sees a flat list of verified claim strings, not the
   sources — so it drops source-local nuance the inline agent reads directly ("approved safeguard mechanism").
3. **Isolation can't separate signal from noise.** With long noisy sources, each distill agent — seeing ONE
   source alone — extracts boilerplate as "claims" ("the supervisory architecture anticipates cooperation
   mechanisms…"). The flattened list then drowns the real facts; dispatch even marked true obligations
   "unverified" and its freshness collapsed to 0.35 at haiku (loops 4–5). INLINE, seeing all sources at once,
   recognises the repeated boilerplate as noise.

The inline advantage **scales with the number of independent units the synthesis must integrate**: 5 sources →
near-tie (loops 1, 7); 24 sources → large win (loops 2–5). This is the opposite of the framework's original
design intuition that fan-out's per-source isolation is a free context-saver — for a synthesis whose quality
depends on the whole-corpus view, isolation is lossy.

**Two factors compound** (a clean 2×2, Δq = dispatch − inline): weaker models and longer/noisier sources each
widen inline's lead, and together more so:

| | short sources | long noisy sources |
|---|---|---|
| **sonnet** | −0.006 (tie, loop 1) | −0.104 (loop 4) |
| **haiku** | −0.047 (loop 16) | −0.239 (loop 5) |

A weaker extractor reading sources in isolation is the worst case — it can least afford to lose the
whole-corpus view that lets it tell signal from noise.

## Where dispatch IS the right call (the honest boundary)

Dispatch is necessary or better when the benefit is NOT synthesis quality:
- **Capacity** — when the combined inputs exceed one context window, inline physically cannot run; dispatch's
  compact-distillate-per-source is the only option. At a 200k-context model this is rarely hit (every corpus
  here fit comfortably), so the inline default covers the common case.
- **Heterogeneous models/tools** — a tier-assembled composition (e.g. the packaged research-orchestration:
  opus plan/search/distill/brief, sonnet verify) CANNOT be honored in one context (one context = one model).
  Its only faithful execution is dispatch. This is a real dispatch-necessity already shipped in the repo.
  But note (loop 22): when tested as a *quality/cost* play rather than a necessity — mixed-tier dispatch
  (sonnet plan/brief, haiku distill/verify) vs inline-sonnet on 24 sources — inline still won
  (q 0.973 vs 0.881, 5.7× cheaper): the cheap grunt steps added noise. Heterogeneity helps only when
  capacity already forces you off the inline path; it does not buy quality on its own.
- **Latency** — independent fan-out items run in wall-clock parallel under dispatch.

## Deliverable: the improvement to `package-composition`

The packaged-skill renderer (`src/packager/render.ts`) used to default every fan-out step to
*"run once per item, each in an isolated agent"* — which these loops show is harmful-by-default for synthesis.
Changed (loop 6, TDD, 4 new tests, 328 total pass):
- The fan-out line now reads **inline-first**: process items in the same context; dispatch one isolated
  subagent per item only as a **capacity** fallback.
- A new **`## Execution`** section states the decision rule: run the whole skill in one context by default;
  deploy subagents per step/item only for capacity, heterogeneous models/tools, or latency — with the explicit
  note that dispatching is a capacity/parallelism trade, not a quality move.
- All three `packaged/*/SKILL.md` regenerated and structurally re-validated; the `package-composition`
  SKILL.md doc documents the new section + the evidence.

## Caveats

- Stubbed search isolates the execution variable but removes real-web retrieval differences; the finding is
  about how the *fetched material* is processed, not about retrieval.
- One judge family (sonnet, corpus-grounded). Deterministic metrics (judge-independent) corroborate the
  "both factually correct, inline more complete" split. An opus-judge inter-rater pass was deferred (session
  limit).
- n=2 seeds/loop; CIs exclude 0 in every non-tie regime. The effect is large and monotone, not marginal.
- Tested on a synthesis-shaped research composition. A pure map with a trivial reduce (no cross-unit synthesis)
  would not show the synthesis-fragmentation penalty — there dispatch's parallelism is free.

## Recommendation

Package compositions as **inline prose by default** (what the framework already emits, now with explicit
guidance). Treat "deploy subagents directly" as a capacity/heterogeneity/latency switch, documented in the
`## Execution` section — never reach for it expecting better answers when the work fits one context.
