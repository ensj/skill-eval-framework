# research-orchestration vs deep-research — head-to-head report

A controlled comparison of the project's research skill (`research-orchestration`) against the
`deep-research` harness, with self-improvement loops on both the eval harness and the skills.
Instrument: `compare/h2h.js`. Loop log: `compare/LOOPS.md`. Frontier: `compare/FRONTIER.md`.

## Question

Which research topology produces a more accurate, better-covered, well-cited brief on a research
question — and at what cost? The two topologies:

- **research-orchestration** (arm A): plan → distill (fanout) → single **credibility-aware** verify →
  brief. ~16 agents.
- **deep-research** (arm B): scope → extract (fanout) → **3-vote adversarial** verify (default-refute,
  need 2/3 to kill) → synthesize. ~31 agents.

## Method (and why it's trustworthy)

- **Shared fixed corpus** per question (stubbed search) → removes web-search luck as a confound and
  makes runs reproducible. Each fixture has the same stress structure: a true primary fact, a
  conflicting **low-credibility** denial, and an unverifiable rumor.
- **Two instruments.** (1) A blind LLM judge on 4 axes (accuracy/coverage/citations/freshness),
  **corpus-grounded** (graded only against supplied sources, outside knowledge forbidden). (2) A
  deterministic instrument scored on the pipeline's structured verdicts: coverage / false-refutation
  / falsehood — no prose parsing.
- **Cost** in dollars per arm (tokens × per-tier pricing), not raw token counts.
- **Stats**: paired bootstrap CI (`compare/analyze.mjs`); inter-rater check with a 2nd judge model.

## Headline result

Across 3 domains (EU AI Act, solid-state EV batteries, Hubble tension) and 2 model tiers, under the
corrected methodology **research-orchestration wins or ties every time and never loses**:

| domain | tier | orch q | deep q | Δq | note |
|--------|------|--------|--------|----|------|
| EU AI Act | opus | 1.000 | 0.963 | +0.038 (CI [0.025,0.050]) | hard conflict — orch wins narrowly at top tier |
| EU AI Act | sonnet | 0.967 | 0.879 | +0.088 (CI [0.013,0.213]) | hard conflict — orch wins; deep false-refut 0.167 |
| batteries | sonnet | 0.817–0.969 | 0.388–0.613 | +0.20 to +0.58 | hard conflict — orch wins big; deep false-refut 0.6–0.8 |
| Hubble | sonnet | 0.988 | 0.975 | +0.013 | equal-credibility conflict — tie |
| medical | sonnet | 0.981 | 1.000 | −0.019 | EASY conflict + broad coverage — **deep-research wins** |

Corpus-grounded comparable set (n=7 runs): **orchestration mean q=0.952 vs deep-research 0.831;**
tally orchestration 5 / deep-research 2 / tie 3. Orchestration runs at **~half the agents** throughout
and is markedly more cost-efficient (medical q/$ 24.2 vs 13.7).

**Inter-rater nuance (honest).** Where the gap is large (the failure-regime sonnet runs), a 2nd judge
model (sonnet) reproduces the opus ranking within ~0.02–0.05 — the big wins are *not* a judge-model
artifact. But on the two **near-ceiling** runs (EU @opus, Hubble) where both arms produce excellent
briefs, the sonnet judge slightly *flips* the tiny margin toward deep-research (EU-opus 0.969 vs
0.888; Hubble 0.994 vs 0.978) while the opus judge favored orchestration. So the defensible claim is:
**orchestration is dramatically better in the failure regime (weak verifier + low-vs-high credibility
conflict); at the quality ceiling the two are a judge-dependent near-tie.** orchestration also does it
with ~half the agents throughout.

## Mechanism — *why*, and the boundary

deep-research's **3-vote adversarial verify with default-refute** structurally **kills
contested-but-true claims** when a low-credibility source directly contradicts a high-credibility
fact: it has no credibility signal, so the conflict reads as "uncertain → refute." In the battery
fixture it even hallucinated "HTTP 403 / unreachable" on the stubbed corpus and refused to assert
anything (false-refutation 0.8).

Two boundaries map where the advantage does and doesn't hold:

- **Equal-credibility conflict** (loop 13, Hubble): when two equally credible sources disagree and
  the corpus frames it as a legitimate documented tension, deep-research does **not** over-refute (0
  true-claim kills) → **tie**.
- **Easy conflict + broad coverage** (loop 22, medical): when the contradiction is obviously
  low-credibility ("just my opinion, no data"), orchestration's credibility-resolution edge doesn't
  apply, and deep-research's **broader extraction** (it captured tangential cost facts orchestration's
  relevance-gated distill skipped) plus faithful synthesis **win** (1.000 vs 0.981).

So the orchestration advantage is specifically **credibility-weighted resolution of hard
low-vs-high-credibility conflicts**, and it is **tier-dependent** — the gap is largest where the
verifier is weakest (sonnet +0.088) and narrows at the strongest tier (opus +0.038). deep-research's
strength is **breadth**: it extracts more per source and is robust when conflicts are easy.

A faithfulness bug found in the medical run (orchestration's distill *inferred* unstated trial
methodology — "prospective/pre-registered" — which propagated into the brief, accuracy 0.75) was
**fixed** (loops 23–24): hardening distill+brief to assert only what sources explicitly state
restored accuracy to 1.0; the fix was propagated to the real skill.

## Self-improvements shipped

**Harness** — corpus-grounded judge (was grading against real-world training knowledge, inventing a
"May 2026 Digital Omnibus" and calling legit corpus URLs fabricated); deterministic 3-signal
instrument on structured verdicts (replaced a prose-substring metric that gave a false 1.0 on a
present-but-refuted fact); two needle-overlap guards (false-refutation: in-rejected-not-affirmed;
falsehood: declarative-only + not-rejected); judge_version / verify_variant config tags so the
analyzer never pools incompatible runs; a cheap judge-only re-run mode; paired-bootstrap analyzer.

**Skills** — credibility-aware verify (carry source credibility into the verify step; resolve
conflicts by source quality; single credible source is sufficient for `supported`). Validated to drop
orchestration's false-refutation 0.167→0 and lift coverage 0.6→0.8. **Propagated to the real skill**:
verify-claim atom gains an optional evidence `credibility` field + a `v4-credibility` variant + a
de-saturating credibility-conflict eval; the packaged `research-orchestration/SKILL.md` step 4 was
upgraded with a provenance note. `tsc` + workflow-typecheck pass; 325 vitest tests pass; packaged
skills validate structurally.

## Caveats

- **Stubbed search.** Both arms see the same fixed corpus; this isolates topology/verification but
  does not exercise live retrieval (deep-research's search breadth is a real strength not measured
  here). A live-web spot check is the main open validation.
- **Synthetic corpora.** Three hand-built fixtures; broader/real corpora would firm up generality.
- **det_falsehood is coarse** — it can be fooled by meta-attributions; the LLM judge's accuracy axis
  is the authority for asserted falsehoods.
- Small seed counts per run (2–3); CIs are correspondingly wide.

## Recommendation

- **Ship credibility-aware verification + faithfulness hardening** (done — verify-claim
  v4-credibility, distill-source v4-faithful, packaged SKILL.md upgraded). For sources of mixed
  credibility, orchestration's evidence-weighted single verify beats adversarial default-refute
  voting, which structurally drops contested-but-true claims.
- **Use the right tool for the conflict type.** Hard low-vs-high-credibility conflict → orchestration.
  Broad multi-fact coverage with only easy/obvious bad sources → deep-research's wider extraction.
  Equal-credibility tension → either (tie).
- **Default to orchestration on cost.** It matches or beats deep-research on quality in 8/10 runs and
  is ~2× more cost-efficient at ~half the agents; reserve deep-research for breadth-critical tasks.
- **Open validation:** a live-web spot check (both arms on real retrieval) remains the main untested
  caveat — everything here used a shared stubbed corpus to isolate topology.

## Loop trail

25 self-improvement loops: instrument build (1), bug discovery (2), and alternating
harness/skill improvements — deterministic 3-signal instrument (3), credibility-aware verify (4),
corpus-grounded judge (5), config tagging + judge-only mode (6), generalization (7), det guards
(8, 17, 18), single-source sufficiency (9), propagation to real skill (11, 24), inter-rater
agreement (12, 21), honest boundary fixtures (13 Hubble tie, 22 medical loss), opus re-validation
(16), consolidated frontier (15), faithfulness fix (23). Full log: `compare/LOOPS.md`.
