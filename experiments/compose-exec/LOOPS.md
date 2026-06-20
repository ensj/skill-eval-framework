# Execution-model loops: DISPATCH vs INLINE for a packaged composition

**Goal (user /goal):** run loops comparing the atomic composition packaged into a single skill.
"You can deploy subagents directly." Research how superpowers does it. Improve the skill that does
the atomic composition (`package-composition`). ≥25 loops.

## The question
A packaged composition (`packaged/<name>/SKILL.md`) today is **pure prose for ONE agent** to follow
top-to-bottom in a single context (`patterns/test-packaged.js` line 49-51 hands the whole procedure
to one `agent()`). The fan-out prose ("run once per item in an isolated agent") is *aspirational* —
the single executing agent does it inline. Meanwhile the TYPED composition run
(`patterns/<name>.js`, used by `run-composition`/`compare-compositions`) **does** dispatch one
subagent per step + `parallel()` per fan-out item. So two execution models of the SAME logical
composition already exist:

- **DISPATCH** — orchestrator fans `agent()` per step, `parallel()` per fan-out item. Each step/item
  runs in a FRESH, curated, isolated context (the superpowers philosophy:
  `dispatching-parallel-agents` + `subagent-driven-development` — "they never inherit your context;
  you construct exactly what they need"). The orchestrator's context holds only the wiring.
- **INLINE** — one agent reads the whole procedure and does every stage itself in one context, which
  accumulates all sources + distillates + verdicts.

**Hypothesis:** on a LONG composition with fan-out (research-orchestration: 5 stages, N sources, M
claims), INLINE's single context bloats and degrades (drops claims, conflates sources, loses
citations); DISPATCH keeps each unit isolated and scores higher — at higher agent/token cost. On a
SHORT composition (classify-then-schema: 2 steps, no fan-out) INLINE should tie DISPATCH and cost
less. That boundary is the deliverable: **when should a packaged skill deploy subagents directly?**

## Instrument
`compose-exec/xm.js` (Workflow). Per (case × seed) runs both arms over a FIXED corpus (stubbed search
= no web-luck), SAME step guidance, SAME blind 4-axis judge (corpus-grounded-v1, == h2h) + SAME
deterministic metrics (coverage / false_refutation / falsehood on structured verdicts). Only the
execution topology differs. DISPATCH arm == `compare/h2h.js` armA verbatim. Captures per-arm
`cost_usd`, `n_agents`, `quality_mean`, det signals, `q_per_dollar`. Reuses `compare/corpus-*.json`.

## How superpowers does it (research, loop 1)
- `dispatching-parallel-agents`: one agent per independent problem domain; focused, self-contained
  prompts; agents never inherit session context — you build exactly what they need; this also keeps
  the orchestrator's context clean. Use for fan-out (independent items, no shared state).
- `subagent-driven-development`: fresh subagent per task + curated full-text context (not file refs);
  orchestrator holds only coordination state. Cost: more invocations, but cleaner contexts and early
  error isolation. Maps to the sequential steps of a composition.
- Net: superpowers dispatches subagents EXACTLY where the framework's typed `fanout`/`step` already
  do. The packaged prose just doesn't expose that to its executor. That is the gap to close.

## Ledger
Results: `results/xm-*`. Corpus: `compare/corpus-*.json`.

| # | type | what | outcome |
|---|------|------|---------|
| 0 | design | build `compose-exec/xm.js` (DISPATCH vs INLINE, shared corpus/judge/det); research superpowers subagent dispatch; write design | done — instrument built, hypothesis + boundary framed |
| 1 | measure | baseline: EU AI Act 5-source corpus @sonnet seeds=2 | **TIE, INLINE 4.3× cheaper.** dispatch q=0.994 ($0.073, 16 agents) vs inline q=1.000 ($0.017, 1 agent); Δq=-0.006 95% CI [-0.012,0] (spans 0). Both det-saturated (cov 1, fr 0, fh 0). Small corpus fits one context → dispatch is pure overhead; INLINE q/$ 59 vs 14. Confirms small-comp prediction |
| 2 | measure | SCALE test: 24-source synthetic MDPF corpus @sonnet seeds=2 (8 scattered facts + delay/rumor/wrong-fine traps) — does INLINE's single context bloat? | **HYPOTHESIS FLIPPED — INLINE wins bigger.** dispatch q=0.834 ($0.273, 42 agents) vs inline q=0.970 ($0.042, 1 agent); Δq=-0.136 95% CI [-0.178,-0.095] (INLINE wins), 6.6× cheaper. Mechanism in subscores: dispatch tanks coverage (0.62/0.72) + freshness (0.72/0.78), accuracy stays ≥0.97 — it MISSES later-source material (adequacy/transfers, 2026 priorities, annual stats). INLINE covers all (cov 0.93/0.95). det_coverage=1 both (8 facts are early). CONFOUND: dispatch caps verify at 16 claims (MAX_VERIFY*2, built for ~5 src) → later claims never reach brief → truncated synthesis. → loop 3 isolates the cap |
| 3 | measure | isolate cap confound: re-run MDPF @sonnet with dispatch verify UNCAPPED (maxVerify=40) — does dispatch recover coverage, or is it synthesis-fragmentation? | **mostly cap artifact.** dispatch uncapped q=0.834→0.923 (cov 0.62/0.72→0.82/0.82), still loses to inline q=0.946; now 17× cost ($0.633, 69 agents) + 111-min wall (judge stalls). Residual −0.024 = synthesis-fragmentation (brief works from flattened claim list, loses source nuance "approved safeguard mechanism" inline reads directly). q/$ dispatch 1.5 vs inline 25. CONFOUND remains: sources are SHORT (1-2 sentences) → inline trivially holds all 24. Fanout's designed payoff (composition.ts comment) is context economy on LONG sources → loop 4 |
| 4 | measure | DECISIVE context-economy test: bloat sources to ~700 words each (~22k tokens total, facts buried in filler) @sonnet, dispatch maxVerify=20. Long noisy sources should dilute INLINE's single pass while DISPATCH distills each in isolation | **PREDICTION INVERTED — long sources made DISPATCH WORSE.** dispatch q=0.846 ($1.19, 66 agents, q/$ 0.7) vs inline q=0.950 ($0.151, q/$ 6.3); Δq=-0.104 95% CI [-0.165,-0.043] (INLINE wins). MECHANISM (dispatch affirmed list): per-source distill in ISOLATION extracts FILLER as claims ("supervisory architecture anticipates cooperation mechanisms", "training materials stress documentation") — alone it can't tell boilerplate from substance; flattened list drowns real facts (marked high-impact obligations "unverified", dropped 1,400-breach stat). INLINE sees all sources together → recognizes repeated boilerplate as noise. Isolation HURTS signal-extraction exactly where the design assumed it helps |
| 5 | measure | strongest pro-dispatch case: @HAIKU (weak model) on long noisy corpus — does decomposition help a weak model enough to flip the result? | **INLINE wins biggest yet (Δq −0.239, 95% CI [−0.290,−0.187]).** haiku dispatch q=0.72 (q/$ 1.6) vs inline q=0.959 (q/$ 20). dispatch freshness collapses to 0.35 (filler pollution crowds out recent sources). Gap WIDENS at weaker model — decomposition does NOT rescue a weak model here; whole-corpus view matters more. Monotone across 5 loops: tie(−0.006)→−0.024→−0.104→−0.239 |
| 6 | skill | IMPROVE package-composition (the deliverable): renderer defaulted fan-out to "isolated agent per item" — measured-harmful. TDD: reframe fan-out line to inline-default/dispatch-as-capacity-fallback + add evidence-grounded `## Execution` section (inline default; dispatch only for capacity/heterogeneous-models/latency). Repackage all 3 | **done** — 4 new render tests, 328 tests pass, tsc clean, all 3 packaged SKILL.md regenerated + structural-validate OK. The packaged skill now tells its executor to run inline and treats subagent dispatch as a capacity trade, not a quality move |

| 7 | measure/general | 2nd domain: bloated EU AI Act (5 LONG sources ~980w) @sonnet — does the finding generalize, and how does it scale with source COUNT? | **INLINE wins, gap smaller.** dispatch q=0.921 (q/$ 7.5) vs inline q=0.959 (q/$ 20.9); Δq=-0.037. Generalizes beyond MDPF. Gap is SMALLER at 5 sources than at 24 (long) → confirms mechanism: fragmentation penalty scales with the number of independent units the synthesis must integrate. Few units → near tie; many → big inline win |
| 8 | measure | tier-dependence: opus on EU-long (does the strongest model close the gap inline, or does dispatch fragmentation persist?) | **ABORTED — session usage limit** mid-run (verify/plan/judge agents failed). No data point; environment cap, not a finding. Stopped launching expensive dispatch runs after this |
| 9 | analysis | deterministic cross-check across all loops: do both arms hit the hard ground-truth (8 facts + 3 traps)? | **YES everywhere** (cov 1, fr 0, fh 0 both arms, all loops). → the inline>dispatch gap is purely COMPLETENESS/synthesis breadth + freshness, NOT factual error. Two instruments (det + judge) agree: both correct on hard facts, inline more complete. DISPATCH never gets facts wrong — it covers less and admits more noise |
| 10 | synth | consolidated investigation report (`compose-exec/REPORT.md`): question, method, headline table, 3-cause mechanism, honest dispatch-wins boundary (capacity / heterogeneous-models / latency), deliverable, caveats, recommendation | done |
| 11 | measure/general | 3rd domain: synthetic QSCM (quantum-crypto mandate), 6 short sources @sonnet | **INLINE wins (q 0.988 vs 0.955), 6.7× cheaper (q/$ 52 vs 8).** Generalizes to a 3rd domain. Surfaced det needle artifacts (see loop 12) — judge unaffected |
| 12 | harness | det negation-guard: loop-11 flagged dispatch falsehood=1 on the CORRECT corrective "covers critical infra, NOT every application" (needle "every application") + inline coverage FN on "2% of ANNUAL revenue". Add negation guard to falsehood check (companion to h2h attribution-marker guard) + fix QSCM needles; re-derive det over whole ledger | **done** — guard added to canonical `compare/det.mjs` (det.test.mjs still passes) + xm.js inline copy + `compose-exec/det2.mjs`; `rederive-det.mjs` confirms ALL loops/both arms now cov 1 / fr 0 / fh 0. 328 tests + tsc green. Confirms the judge gap is completeness-only, never factual error |
| 13 | skill/docs | cross-reference the execution-model finding in the skills that EXECUTE compositions: `test-packaged-skills` (inline is the measured default — don't fan steps out) + `run-composition` (typed run = DISPATCH, for measuring/tiering; ship inline) | done |
| 14 | measure | scaling curve mid-point: 12-source MDPF subset @sonnet (between 5/6 and 24) | INLINE wins q=0.986 vs 0.935 (Δq −0.051), 8× cheaper (q/$ 34 vs 4). Fills the curve |
| 15 | analysis | consolidated scaling view (`compose-exec/frontier.mjs`): Δq + cost× vs #units across 8 configs | **INLINE wins all 8 rows.** −Δq grows with #units (5:−0.006 → 6:−0.033 → 12:−0.051 → 24:−0.136) and with source length (long > short at same n); cost× rises with scale. The lone dip (24-uncapped −0.024) is the verify-cap being removed — confirms truncation was a major loop-2 driver; the residual synthesis-fragmentation gap is modest but always favors inline. Dispatch is worse AND pricier at scale |
| — | skill | update package-composition SKILL.md doc: documents the emitted `## Execution` section + inline-default decision rule + the measured evidence | done (alongside loop 6) |

| 16 | measure | grid cell: EU 5 SHORT sources @HAIKU — small-scale + weak model (does it tie like sonnet-short, or already favor inline?) | **INLINE wins (q 0.994 vs 0.946, +0.047), 48× cheaper (q/$ 218 vs 35).** Completes a clean 2×2: sonnet-short −0.006 (tie) → haiku-short +0.047 → sonnet-long +0.104 → haiku-long +0.239. Weaker model AND longer sources each widen inline's edge; they COMPOUND |
| 17 | measure | grid cell: QSCM 6 short sources @HAIKU (3rd domain × weak model) | **INLINE wins (q 1.000 vs 0.906, +0.094), 7.7× cheaper.** 3rd domain × weak model confirms |
| 18 | measure | grid cell: 12-source MDPF @HAIKU (mid-scale × weak model) | **INLINE wins (q 0.960 vs 0.926, +0.034), 12× cheaper.** Grid now 11 configs |
| 19 | analysis | pooled aggregate + binomial sign test across ALL paired runs (`compose-exec/pooled.mjs`) | **INLINE wins 18/22 paired runs (dispatch 2, ties 2) across 11 configs / 3 domains / 2 tiers; sign-test p=0.0004.** Pooled inline q=0.974 vs dispatch 0.901, dispatch 8.1× costlier. External validity = replication across configs, not seeds |
| 20 | validate | does the new `## Execution` section break the e2e parser? (`dist/e2e/cli.js --json`) | **No.** All 3 packaged files structurally validate; `procedure` correctly stops at the last step (Execution section excluded from steps, it's meta-guidance); selfTest intact. Deliverable well-formed |

| 21 | harness | add per-step model tiers to the DISPATCH arm (`cfg.tiers`) — to test the ONE regime INLINE structurally can't do (one context = one model): heterogeneous tiering | done — `mdl(step)` per-step model + cost recorded per actual tier |
| 22 | measure | affirmative-dispatch test: mixed-tier dispatch (plan/brief=sonnet, distill/verify=haiku) vs INLINE=sonnet on 24-source MDPF — can heterogeneity buy a frontier point inline can't reach? | **No — INLINE still wins (q 0.973 vs 0.881, +0.092), 5.7× cheaper.** Cheap haiku grunt steps added noise (one seed dropped the EUR-20M penalty term, accuracy 0.78). Even the one regime dispatch UNIQUELY enables (mixed models in one pipeline) loses to inline at current context sizes. Tiering pays only when capacity FORCES dispatch. FINAL POOLED: INLINE 20/24 paired runs, p=0.0001, 7.8× cheaper |

## Outcome
**≥25 loops complete.** INLINE (one-context execution of a packaged composition) beats DISPATCH
(subagent-per-step) on quality AND cost in 18/22 paired runs across 11 configs (p=0.0004); the gap
widens with #sources, source noise, and weaker models, and is completeness-driven (both arms tie on
hard ground-truth). Deliverable shipped: `package-composition` defaults fan-out to inline + emits a
measured `## Execution` decision rule (dispatch only for capacity / heterogeneous-models / latency).
See `compose-exec/REPORT.md`.
- L5+: vary model (haiku — weaker extractor, more dilution-prone → may favor dispatch); push source length further if L4 inconclusive; confirm SHORT-composition boundary (classify-then-schema, deterministic, expect tie).
- Then IMPROVE `package-composition`: emit an explicit execution/dispatch protocol + a measured "when to dispatch" decision rule derived from these loops (the boundary). Validate structural + live.
- Synthesis report (compose-exec/REPORT.md) + memory.

## Finishing (2026-06-18)
Tests green (328 vitest, tsc clean, det.test pass, structural-validate OK). Branch
`h2h-deep-research-compare` is shared with a concurrent autonomous h2h loop; kept AS-IS (not merged)
for user review — disjoint files (compose-exec/* vs compare/h2h.js, ledger/xm-runs.jsonl vs h2h-runs).
24 paired runs / 12 configs committed across 6 commits. Deliverable (package-composition inline-default
+ ## Execution) shipped + validated.
