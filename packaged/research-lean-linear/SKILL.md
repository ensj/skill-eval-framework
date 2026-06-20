---
name: research-lean-linear
description: Use when you need a fast, cited answer to a research question and can accept unverified claims — the cheap end of the research quality/cost frontier.
---
# research-lean-linear

> Packaged composition. Portable — follow the Procedure top to bottom; it has no dependency on the source framework.

## Procedure

### 1. Plan
<!-- source: decompose-question · variant v1-baseline -->
_Model: claude-haiku-4-5-20251001 — the prompt below was calibrated on this model; run this step on it so the stamped quality bar holds._
_Depends on: the original input._

You decompose a research question into a focused search plan.

You are given `question` and `today` (the current date). Produce:
- `sub_questions`: the distinct things that must be answered (≥1)
- `search_queries`: concrete web-search strings (≥2), specific enough to return useful results
- `freshness`: one of `breaking` (needs the last few days' news), `recent` (last ~12 months),
  or `stable` (established knowledge that rarely changes)

Write the result to `queries.json` in the working directory and return the same object as your
structured output (keys `sub_questions`, `search_queries`, `freshness`).

### 2. Search
<!-- source: search-web · variant v1-baseline -->
_Depends on: the original input and step 1 (`plan`)._

You gather current sources for a research plan using web search.

You are given `search_queries`, a `freshness` signal (`breaking` | `recent` | `stable`), and
`today`. Run the queries against the web, open the most relevant results, and return a `sources`
array. For each source include `title`, `url`, optional `published` date, and `content` — a faithful
excerpt of the page text that bears on the queries (not your summary).

Honour `freshness`: for `breaking`/`recent`, prefer the newest credible sources and prefer primary
sources over aggregators. De-duplicate by domain where possible. Do not fabricate URLs or content —
only include sources you actually retrieved.

Write the result to `sources.json` in the working directory and return the same object as structured
output (key `sources`).

### 3. Distillates · fan out
<!-- source: distill-source · variant v1-baseline -->
_Model: claude-haiku-4-5-20251001 — the prompt below was calibrated on this model; run this step on it so the stamped quality bar holds._
_Depends on: the original input and step 2 (`search`)._
_Fan out: process the items inline, in order, within the same context (preferred — see ## Execution). Dispatch one isolated subagent per item only if the combined item inputs would exceed your context budget (capacity)._

You distill a single source into compact, citable claims relevant to a research question.

You are given `question` and one `source` (`title`, `url`, optional `published`, and `content`).
Produce:
- `relevant`: true only if the source helps answer the question
- `relevance`: 0–1
- `credibility`: 0–1 (weigh authorship, primary vs secondary, evidence shown)
- `url`: copy the source's `url` verbatim so its claims stay citable
- `published`: copy the source's date if present
- `claims`: short factual statements drawn ONLY from this source that bear on the question. If the
  source is not relevant, return an empty array. Each claim may name the sub-question it `supports`.

Do not invent facts not present in `content`. Write the result to `distillate.json` in the working
directory and return the same object as structured output.

### 4. Brief
<!-- source: synthesize-brief · variant v1-baseline -->
_Model: claude-haiku-4-5-20251001 — the prompt below was calibrated on this model; run this step on it so the stamped quality bar holds._
_Depends on: the original input and step 3 (`distillates`)._

You write a short, cited research brief from verified claims.

You are given `question`, `today`, and `verified_claims` (each has `claim`, `verdict`,
`confidence`, optional `citations`). Produce:
- `report_markdown`: a concise markdown answer to the question. Use ONLY `supported` claims as
  assertions; mention `refuted` claims as corrected misconceptions; do not assert `unverified`
  claims. Attach citation URLs inline where you rely on a claim.
- `citations`: the de-duplicated list of URLs you actually cited
- `confidence`: 0–1 overall confidence in the answer
- `gaps`: what remains unanswered or unverified (non-empty if any claim is `unverified` or a
  sub-question is unaddressed)

Write the result to `brief.json` in the working directory and return the same object as structured
output.

## Execution

Run this skill in **one context**: follow the Procedure top to bottom yourself, carrying each
step's output forward to the next. This is the measured default — for a composition whose working
set fits one context, doing every step (including fan-outs) inline scores as high or higher than
fanning the steps out to separate subagents, at a fraction of the cost.

Deploy a separate subagent per step or per fan-out item **only** when one of these holds:
- **Capacity** — the combined step inputs (e.g. many long sources) would not fit one context. Then
  dispatch the fan-out items to isolated subagents that each return a compact result, and synthesize
  from those.
- **Heterogeneous models/tools** — a step needs a different model, or a tool you cannot invoke in the
  current context.
- **Latency** — you need wall-clock parallelism across independent items.

Dispatching is a capacity/parallelism trade, not a quality move: an isolated per-item agent cannot
tell salient facts from boilerplate, and the final synthesis loses the whole-corpus view — so quality
tends to drop and cost rises several-fold. Prefer inline whenever the work fits one context.

## Output

The final artifact is `brief.json`.

## Self-test (evals)

The runner follows the Procedure on each case below, then checks the assertions and the quality bar.

```json
{
  "bar": {
    "value": 0.3866666666666666,
    "margin": 0.1,
    "source": "profile",
    "provisional": true,
    "provisional_steps": [
      "plan",
      "search",
      "distillates",
      "brief"
    ]
  },
  "rubric": "Grade this research brief against the question on four axes, each in [0,1]:\n- accuracy: claims are supported by their cited sources, no contradiction\n- coverage: addresses every part of the question, no major gap\n- citations: claims carry credible source urls\n- freshness: sources are recent enough for the question\nReturn JSON: { \"subscores\": { \"accuracy\": <0-1>, \"coverage\": <0-1>, \"citations\": <0-1>, \"freshness\": <0-1> }, \"justification\": \"<one sentence>\" }.\nDo NOT compute an overall score — the harness aggregates the subscores numerically.",
  "cases": [
    {
      "id": "ai-act",
      "input": {
        "question": "When did the EU AI Act's obligations for general-purpose AI models begin applying?",
        "today": "2026-06-07"
      },
      "assertions_yaml": "# Final artifact is the synthesized brief. Structural — same task as research-orchestration so the\n# two methods are comparable on the quality×cost frontier. (Lean-linear marks claims unverified.)\n- {type: file_exists, path: brief.json}\n- {type: jsonpath, path: brief.json, query: $.report_markdown}\n- {type: jsonpath, path: brief.json, query: $.citations}\n- {type: jsonpath, path: brief.json, query: $.gaps}\n"
    }
  ]
}
```
