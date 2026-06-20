# Research-orchestration tier frontier (cost × quality across model layers)

**Question:** for the research-orchestration composition (plan → distill fanout → credibility-aware
single verify → brief), what is the cheapest per-step model-tier assignment that provably does not
lose composition quality?

**Method:** the h2h instrument (`compare/h2h.js`) over the FIXED batteries corpus (the hardest verify
case — a true primary fact + a low-credibility denial + an unverifiable rumor), blind corpus-grounded
opus judge (`corpus-grounded-v1`) + deterministic 3-signal instrument, verify variant
`cred-v2-faithful-v1`, seeds=3 per layer. Cost in dollars via inline tokens × pricing. Tie-test =
two-sample bootstrap on per-seed orchestration quality, epsilon = 0.05 (strict tie ⇔ 95% CI ⊂ ±ε).

## Frontier (batteries corpus)

| layer (orch assignment) | orch q (mean) | cost $/run | q/$ | vs all-sonnet |
|---|---|---|---|---|
| **all-haiku** (plan/distill/verify/brief = haiku) | **0.983** | **0.0267** | **36.8** | **STRICT TIE** Δ=+0.008 CI[−0.008, +0.033] |
| verify@haiku (rest sonnet) | 0.971 | 0.0484 | 20.1 | STRICT TIE Δ=−0.004 CI[−0.029, +0.021] |
| all-sonnet | 0.975 | 0.0988 | 9.9 | — (reference) |
| _deep-research @sonnet (topology baseline)_ | _0.667–0.854_ | _0.077_ | _~11_ | _dominated by all 3 orch layers_ |

## Verdict

**All-haiku orchestration Pareto-DOMINATES** on the batteries corpus: nominally the highest quality
(0.983) AND the lowest cost ($0.0267, ~3.7× cheaper than all-sonnet), strict-tie with all-sonnet
(CI ⊂ ±0.05). The intermediate layers (verify@haiku, all-sonnet) are dominated. **No step requires
escalation on this corpus** — the cheapest tier that provably won't lose quality is haiku for the
*entire* composition.

The tie is a real no-loss finding, not eval weakness: the same instrument discriminates sharply —
deep-research's all-sonnet pipeline scored only 0.667–0.854 (false_refutation up to 0.6; it kills the
true Toyota Q1-2026 production claim and the $25k price under 3-vote adversarial verify). An eval that
separates orchestration from deep-research by 0.13–0.32, yet ties haiku-orch with sonnet-orch, is
telling us tier is genuinely not the bottleneck for this topology here.

**Mechanism:** the orchestration *topology* (relevance-gated distill + credibility-aware single
verify + faithful brief) is what carries quality; haiku executes it faithfully. The model tier is not
the lever on this corpus — the topology is.

## Caveats / scope

- **Single corpus.** "All-haiku suffices" is a property of (orchestration topology × batteries corpus).
  A harder question, longer corpus, or a 2nd domain (EU AI Act) could move the floor up on the
  plan/distill/brief steps. Generalization run = next.
- n=3 seeds/layer; orch quality is very stable (0.95–0.99) so the CIs are tight enough for a strict-tie
  call, but more seeds would narrow them further.
- Search is stubbed (fixed corpus) to remove web-luck — this measures topology+tier, not live retrieval.

## Ledger

`ledger/h2h-runs.jsonl` — runs `wf_949d25e9-bc8` (all-sonnet, loop 31), `wf_9d2ac75f-0bf`
(verify@haiku, loop 30), `wf_17c7421b-0b2` (all-haiku, loop 32).
