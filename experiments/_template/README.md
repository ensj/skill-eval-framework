# <experiment-name>

One-paragraph statement of the question. What about *how we test skills* is this investigation
trying to learn? Name the variable under test and what stays fixed.

## Method (and why it's trustworthy)

- **Fixed confound** — what is held constant (e.g. a stubbed corpus) so the result isn't luck.
- **Two instruments** — the deterministic metric (ground truth, no model) and the blind LLM judge.
- **Cost** — token-priced dollars per arm, not raw tokens.
- **Stats** — the rule that decides (paired bootstrap CI / adaptive sweep / sign test).

## How to run

```bash
node experiments/<experiment-name>/run.mjs   # or describe the Skill/Workflow invocation
```

## Headline

(Fill in once you have a result. State the effect, its CI, and the cost ratio.)

## Mechanism

(Why does the effect happen? Where does it stop holding — the boundary?)

## Caveats

(What this does NOT measure. Be honest; this is half the value.)

## Loop trail

See [`LOOPS.md`](LOOPS.md).
