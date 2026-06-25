---
name: research-orchestration
description: Use when you need an accurate, current, cited answer to a research question and want every claim verified against its source before it is asserted.
---
# research-orchestration

> Packaged composition. Portable — follow the Procedure top to bottom; it has no dependency on the source framework.

## Procedure

### 1. Plan
<!-- source: decompose-question · variant v1-baseline · run-tier opus -->
_Model: opus — certified run tier (SP2 tier assembly); run this step on it. The prompt below was calibrated on claude-haiku-4-5-20251001._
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
<!-- source: search-web · variant v1-baseline · run-tier opus -->
_Model: opus — certified run tier (SP2 tier assembly); run this step on it._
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
<!-- source: distill-source · variant v1-baseline · run-tier opus -->
_Model: opus — certified run tier (SP2 tier assembly); run this step on it. The prompt below was calibrated on claude-haiku-4-5-20251001._
_Depends on: the original input and step 2 (`search`)._
_Fan out: dispatch one isolated subagent per item — each item runs on this step's model (canonical). Only if this whole skill is single-model and the items fit one context may you process them inline in one pass instead (see ## Execution)._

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

### 4. Verdicts · fan out
<!-- source: verify-claim · variant v1-baseline · run-tier sonnet -->
_Model: sonnet — certified run tier (SP2 tier assembly); run this step on it. The prompt below was calibrated on claude-haiku-4-5-20251001._
_Depends on: step 3 (`distillates`)._
_Fan out: dispatch one isolated subagent per item — each item runs on this step's model (canonical). Only if this whole skill is single-model and the items fit one context may you process them inline in one pass instead (see ## Execution)._

You verify a single factual claim against supplied evidence.

You are given a `claim` and an `evidence` array (each item has `url`, `excerpt`, optional
`published`). Decide:
- `claim`: echo the claim verbatim
- `verdict`: `supported` if the evidence affirms the claim, `refuted` if it contradicts the claim,
  `unverified` if the evidence is absent, off-topic, or insufficient
- `confidence`: 0–1
- `corroboration`: the number of independent sources that agree with the claim
- `citations`: the urls whose excerpts back the verdict (empty if `unverified`)
- `notes`: one or two sentences citing which excerpt(s) drove the verdict

Judge only from the supplied evidence — do not use outside knowledge. Write the result to
`verdict.json` in the working directory and return the same object as structured output.

### 5. Brief
<!-- source: synthesize-brief · variant v1-baseline · run-tier opus -->
_Model: opus — certified run tier (SP2 tier assembly); run this step on it. The prompt below was calibrated on claude-haiku-4-5-20251001._
_Depends on: the original input and step 4 (`verdicts`)._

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

**Dispatch one subagent per step (canonical).** Run each step on the model named in its
`Model:` line, and give it the inputs named in its `Depends on:` line — the original input
and/or earlier steps' outputs. Carry each step's output forward under its name; a fan-out step
dispatches one isolated subagent per item. This is the canonical execution: it matches how the
skill was measured (per-step winners + the stamped quality bar) and is the only way the per-step
models are honored.

**Inline opt-in.** If — and only if — this skill is single-model (one `model:` in the frontmatter,
so every step agrees) AND its working set fits one context, you MAY instead run the whole Procedure
in a single context, carrying each output forward yourself. For a uniform synthesis skill this often
matches dispatch quality at a fraction of the cost (measured: compose-exec). Do NOT run inline when
the steps name different models — one context is one model, so per-step model directives cannot be
honored inline.
## Output

The final artifact is `brief.json`.

## Self-test (evals)

The runner follows the Procedure on each case below, then checks the assertions and the quality bar.

```json
{
  "bar": {
    "value": 0.57,
    "margin": 0.1,
    "source": "profile",
    "provisional": true,
    "provisional_steps": [
      "plan",
      "search",
      "distillates",
      "verdicts",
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
      "assertions_yaml": "# Final artifact is the synthesized brief. The pipeline hits the live web end-to-end, so the cited\n# URLs are not predictable and brief_metrics' citation precision/recall (which need a fixed allowed-URL\n# corpus) do not apply. Instead we anchor on the FACTUAL ANSWER — the EU AI Act's GPAI-model\n# obligations began applying on 2 August 2025 — with a deterministic regex on the brief body plus an\n# llm_judge that grades the answer's correctness, attribution, and that it doesn't conflate the GPAI\n# tranche with entry-into-force (1 Aug 2024) or the high-risk tranche (2026/2027). Without this, a\n# well-formed-but-wrong brief passes the structural checks at ~1.0 and the e2e check proves only that\n# the pipeline ran, not that it answered.\n- {type: file_exists, path: brief.json}\n- {type: jsonpath, path: brief.json, query: $.report_markdown}\n- {type: jsonpath, path: brief.json, query: $.citations}\n- {type: jsonpath, path: brief.json, query: $.gaps}\n# Deterministic content anchor: the correct date must appear in the body, in any common spelling.\n- {type: regex, path: brief.json, pattern: \"([Aa]ugust 2,? 2025|2(nd)? [Aa]ugust 2025|2025-08-02)\", must_match: true, weight: 1.5}\n- type: llm_judge\n  path: brief.json\n  pass_threshold: 0.75\n  weight: 2.0\n  rubric: \"Judge this research brief answering 'When did the EU AI Act's obligations for general-purpose AI (GPAI) models begin applying?'. The correct answer is 2 August 2025 (12 months after the Act entered into force on 1 August 2024). PASS (score>=0.75) only if ALL hold: (a) it states that the GPAI-model obligations began applying on 2 August 2025; (b) it attaches at least one citation/source URL supporting that date; (c) it does NOT give a different date as the answer for the GPAI tranche — in particular it must not conflate it with entry-into-force (1 August 2024) or the high-risk-system obligations (2 August 2026/2027). Penalize: a wrong or vague date, an uncited answer, or conflating GPAI with another obligation tranche. Return JSON {\\\"score\\\": <0-1>, \\\"pass\\\": <bool>, \\\"why\\\": \\\"<one line>\\\"}.\"\n"
    }
  ]
}
```
