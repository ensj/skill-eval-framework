---
name: classify-then-schema
description: Use when you need to classify a piece of text and design a JSON output schema for a structured response to it.
---
# classify-then-schema

> Packaged composition. Portable — follow the Procedure top to bottom; it has no dependency on the source framework.

## Procedure

### 1. Classify
<!-- source: classify-text · variant v1-baseline -->
_Depends on: the original input._

Classify the input text into exactly one category:
- `question`: asks for information (typically interrogative).
- `instruction`: directs the reader to do something (imperative).
- `narrative`: recounts events or describes, without asking or directing.

Decide the category, give a one-sentence rationale, and a confidence in [0,1]. Write your answer to
`classification.json` in the working directory with keys `category`, `rationale`, `confidence`, and
return the same object as your structured output.

### 2. Schema
<!-- source: design-output-schema · variant v1-baseline -->
_Depends on: the original input and step 1 (`classify`)._

You are given a text and its category (`question`, `instruction`, or `narrative`). Design a JSON
Schema for a useful structured response to that text.

The schema MUST be a JSON object with:
- `"type": "object"`
- `"properties"`: an object with at least one named field suited to the text and its category
- `"required"`: an array listing the required property names

Write the schema to `schema.json` in the working directory and return the same object as your
structured output (keys `type`, `properties`, `required`).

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

The final artifact is `schema.json`.

## Self-test (evals)

The runner follows the Procedure on each case below, then checks the assertions and the quality bar.

```json
{
  "bar": {
    "value": 0.9,
    "margin": 0.1,
    "source": "mu_pred",
    "provisional": true,
    "provisional_steps": [
      "classify",
      "schema"
    ]
  },
  "rubric": null,
  "cases": [
    {
      "id": "instruction",
      "input": {
        "text": "Summarize the attached report in three bullet points and send it to the team."
      },
      "assertions_yaml": "- {type: file_exists, path: schema.json}\n- {type: jsonpath, path: schema.json, query: $.type, equals: object}\n- {type: jsonschema, path: schema.json, schema: {type: object, required: [type, properties, required]}}\n"
    },
    {
      "id": "narrative",
      "input": {
        "text": "The river rose through the night, and by dawn the lower fields were under water."
      },
      "assertions_yaml": "- {type: file_exists, path: schema.json}\n- {type: jsonpath, path: schema.json, query: $.type, equals: object}\n- {type: jsonschema, path: schema.json, schema: {type: object, required: [type, properties, required]}}\n"
    },
    {
      "id": "question",
      "input": {
        "text": "What were the main causes of the supply shortage last quarter?"
      },
      "assertions_yaml": "- {type: file_exists, path: schema.json}\n- {type: jsonpath, path: schema.json, query: $.type, equals: object}\n- {type: jsonschema, path: schema.json, schema: {type: object, required: [type, properties, required]}}\n"
    }
  ]
}
```
