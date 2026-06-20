# experiments/

The lab. Each subdirectory is a self-contained investigation into **how to test skills** — a new
instrument, eval axis, comparison, or methodology stress test. Experiments depend on the core
(`../src/`); the core never depends on experiments. Scaffold a new one from
[`_template/`](_template/) and follow the "Starting a new experiment" playbook in [`../CLAUDE.md`](../CLAUDE.md).

Each experiment carries its own runner script(s), fixed fixtures, a `LOOPS.md` running log, and a
`REPORT.md` conclusion. When an experiment yields something reusable, it gets promoted into `src/`
(with tests) and the experiment dir remains as the rationale.

## Concluded experiments

| Experiment | Question | Headline result |
|------------|----------|-----------------|
| [`compare/`](compare/REPORT.md) | research-orchestration vs deep-research, and the composition-method frontier | Orchestration wins/ties every corpus-grounded run (q 0.952 vs 0.831, ~½ the agents); deep-research's 3-vote default-refute verify **structurally kills contested-but-true claims** in hard low-vs-high-credibility conflicts. Boundary mapped: ties on equal-credibility conflict, loses on easy-conflict broad coverage. Shipped credibility-aware verify + faithfulness hardening to the real skill. |
| [`compose-exec/`](compose-exec/REPORT.md) | Should a packaged composition dispatch a subagent per step, or run inline in one context? | **INLINE beats DISPATCH on quality AND cost** at every scale that fits one context (18/22 paired runs, p=0.0004, 8× cheaper); gap widens with #sources, source noise, weaker models. Mechanism: per-source isolation can't separate signal from boilerplate; both tie on hard ground-truth, so the gap is completeness-only. Dispatch is a capacity/heterogeneous-model/latency trade, not a quality move. |

Both concluded experiments share one open caveat: **stubbed corpora**. Neither exercised live
retrieval. That caveat is the first item in the backlog.

## Idea backlog — new ways to test skills

Prioritized. Each is a candidate experiment; pick one, brainstorm it into a spec, scaffold, measure.

1. **Live-web validation of the topology results** *(highest value — closes the standing caveat in
   both concluded experiments)*. Re-run the orchestration-vs-deep-research h2h and the
   inline-vs-dispatch comparison on **real retrieval** instead of a fixed corpus. Question: do the
   stubbed-corpus conclusions survive live search luck and breadth? First step: a thin live-search
   adapter behind the same runner interface, run on 2 questions, compare to the stubbed verdict.

2. **Eval-the-eval (instrument power / mutation testing).** Inject known-bad outputs (dropped claim,
   inserted falsehood, wrong schema) into the scoring pipeline and confirm each instrument *catches*
   them. Measures whether the deterministic scorer and the judge actually have discriminating power,
   and at what false-negative rate. First step: a mutation generator over a scored run's outputs.

3. **Judge-model robustness as a first-class axis.** The h2h found verdicts can *flip* near the
   quality ceiling depending on judge model. Promote the ad-hoc 2nd-judge spot-check into a systematic
   inter-rater axis: run K judge models, report agreement + which verdicts are judge-dependent. First
   step: parameterize the judge model and emit a per-verdict agreement column.

4. **Human-label anchoring.** Sample N judged outputs, hand-label them, and measure judge↔human
   agreement to validate (or recalibrate) the LLM judge. Without this, the judge is unanchored. First
   step: an export/label/score loop over one saturated and one discriminating eval.

5. **Version-drift regression.** When a new model ships, re-run a frozen `winner.json` and check
   whether the winner survives. Turns skills into regression-tested artifacts. First step: a
   `re-certify` mode that loads a winner, re-sweeps at the new model, and diffs the verdict.

6. **Adversarial-input robustness axis.** Add eval cases that embed distractors / prompt-injection /
   contradictory instructions, and score how much a skill's output degrades. A robustness instrument
   alongside the quality one. First step: an adversarial-case generator for one atom (e.g. classify-text).

7. **Downstream transfer.** A packaged skill wins *in-framework* — does it help in a real project that
   consumes it (e.g. financial-workforce / investment-agent)? Measure end-to-end transfer, not just
   in-vitro quality. First step: pick one packaged skill with a real consumer and define a downstream
   success metric.

8. **Saturation early-warning.** Predict that an eval has saturated *before* spending the full budget,
   from the first seed batch's per-case floor/ceiling spread. Saves budget on dead evals. First step:
   correlate first-batch discrimination with the eventual 4-state outcome across the ledger.

When you start one, move it from this list into a dated `LOOPS.md` entry in its dir, and add it to the
"Concluded experiments" table when it lands.
