---
name: package-composition
description: >
  Package a composition into one portable, pure-prose SKILL.md (topology + frozen winning prompts +
  embedded evals + a stamped quality bar) under packaged/<name>/. Use when asked to "package a
  composition", "export <composition> as a skill", or "make a shippable skill from <composition>".
---

# package-composition

## Preconditions
- From `skill-eval-framework/`. The packager runs via `tsx` (it introspects the composition's `.ts`).
- The composition exists at `src/compositions/<name>/composition.ts`.

## Steps
1. Resolve `<name>` (a directory under `src/compositions/`).
2. Decide flags:
   - `--allow-provisional` — package even if a step is uncalibrated (uses each step's `winner.json`
     variant — if its `variants/<id>.md` is missing the packager now hard-fails rather than substituting
     another prompt; stamps `provisional: true`). Required today:
     no atom's `winner.json` is grade `calibrated` (most are `discriminating` or, pre-hardening-3,
     `rejected` — new sweeps grade non-verdicts `saturated`/`underpowered`; a couple predate the
     `grade` field entirely).
   - `--contract <id>` — a directory under `src/compositions/` whose `contract.ts` holds the rubric
     (e.g. `research`). Adds the rubric + enables `llm_judge` in the bar. Omit for assertion-only
     compositions (e.g. `classify-then-schema`).
   - `--margin <n>` — quality-bar margin (default `0.1`).
3. Run: `npx tsx src/packager/cli.ts <name> [--allow-provisional] [--contract <id>] [--margin <n>]`.
   On strict refusal it lists the uncalibrated steps — either run `eval-sweep` on them first or add
   `--allow-provisional`.
4. Confirm `packaged/<name>/SKILL.md` was written; show its frontmatter and the stamped `bar` from the
   `## Self-test (evals)` JSON block to the user.

## Output format (the portable contract)
The emitted `SKILL.md` is pure prose with **no source-framework leakage**. Per step it renders:
- a header naming only the step **alias** (`### 2. Search`) — internal skill ids and variant labels go
  in an invisible `<!-- source: <skillId> · variant <variant> -->` comment, never visible prose;
- a `_Model:_` line **only when** that step's `winner.json` has a `reference_model` (the model the
  prompt was calibrated on); steps without one show no model line;
- a `_Depends on: …_` line derived from the wiring (`ctx` → "the original input", prior steps →
  "step N (`alias`)") — the raw `(s) => …` mapper JS is **never** emitted;
- the verbatim frozen winning prompt;
- `_Fan out:_` prose for fanout steps — phrased **inline-by-default**: process items in the same
  context, dispatching one isolated subagent per item only as a **capacity** fallback.

It also emits a `## Execution` section (between Procedure and Output) that states the execution-model
decision rule: **dispatch — one subagent per step on its `_Model:_` model — is canonical**. Dispatch
matches the measurement (Δ_predicted + per-step winners) and is the only execution that honors per-step
models; the shipped artifact equals the measured one. **Inline is a uniform-model opt-in**: for synthesis
skills where every step shares one model and the work fits one context, `compose-exec/` (loops 1–5) showed
that running the whole skill inline scored ≥ a subagent-per-step dispatch topology at 4–17× lower cost —
isolated per-item agents can't separate signal from boilerplate and the reduce step loses the whole-corpus
view. That evidence is the rationale for the inline opt-in, not for making inline the default. The emitted
prose now says so.

Frontmatter `description` is a single-line `Use when…` trigger: it prefers the composition's authored
`.describe('Use when…')` text (set in `composition.ts`), and falls back to a derived
`Use when you need to produce \`<artifact>\`.` when none is authored — never "composition"/step-count/
"provisional" jargon. To improve a packaged skill's triggering, add/edit `.describe(…)` on the
composition and re-run the packager. Frontmatter `model:` is stamped **only
when every step shares one model** — mixed pipelines keep model per-step in the body. Per-step models
(assemble-tier / tier-ladder) are now honored at ship time because the canonical execution is dispatch.
Provisional status lives in the self-test `bar`, not the description.
