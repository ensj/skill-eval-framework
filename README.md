# skill-eval-framework

A strongly-typed framework for **measuring AI skills** — prompt variants, model tiers, writing
styles, and multi-step compositions — with statistical rigor and reproducible, provenance-checked
verdicts. It exists to answer one question repeatedly and honestly: *does this skill (or this change
to it) actually work, and how much does it cost?*

The framework is also a **workspace for continuously experimenting with new ways to test skills**.
The stable core (`src/` + the skills in `.claude/skills/`) is the instrument; `experiments/` is
where new evaluation ideas are tried, measured, and written up. See
[`experiments/README.md`](experiments/README.md) for the experiment log and idea backlog, and
[CLAUDE.md](CLAUDE.md) for the "start a new experiment" playbook.

## The idea

A *skill* is a prompt (or a composition of prompts) that does a unit of cognitive work — classify
text, design a schema, verify a claim, synthesize a brief. The framework treats a skill the way you
treat a function under test: pin the inputs (eval **cases**), run **variants** of the prompt across
random **seeds**, score each output with two independent **instruments**, and only declare a winner
when a statistical rule says the difference is real — not seed luck.

Two instruments, always:

1. **Deterministic scorer** (`src/scorer/`) — schema-validates the output and runs explicit
   assertions / brief-metrics against ground truth. No model in the loop; fully reproducible.
2. **Blind LLM judge** — scores axes (e.g. accuracy / coverage / citations) against a *corpus-grounded*
   rubric, blinded via salted-hash tuple dirs, with the judge model pinned and recorded.

When both instruments agree on the ranking, the verdict is trustworthy. When they disagree, that
disagreement is the finding.

## The layers

```
Layer 1  variant sweep      one atomic skill, N prompt variants  →  winner.json (+ verdict)
Layer 2  model / tier       cheapest model tier that still ties  →  model-profile / tier-profile
Layer 3  composition        typed wiring of atoms (seq/fanout/…) →  Δ_predicted vs measured
Layer 4  packaging          freeze a measured composition        →  portable SKILL.md
Layer 5  E2E                agent follows the packaged prose      →  tested == shipped == measured
```

Each layer has a skill that drives it (see the catalog below) and writes a durable artifact.

## Statistical machinery (`src/sweep/`)

- **Adaptive seed rounds** — keep adding seed batches until a precision-width rule decides, capped at `n_max`.
- **Sequential alpha-spending** — repeated looks at the data inflate false-winner rate; alpha is spent
  across looks (Monte-Carlo calibrated: caught a 6.7%-vs-nominal-5% leak, now ~2.0%).
- **Family-wise alpha** for the tier ladder; **paired bootstrap** CIs for composition/h2h comparisons.
- **Four verdict states** — `winner` (CI excludes 0), `tie` (within ε), `inconclusive_saturated`
  (no discriminating cases → harden the eval), `underpowered` (budget exhausted → raise n).
- **Provenance gate** (`reconcile`) — agent-relayed scores are recomputed from disk before any winner
  or ledger row is written; a mismatch writes nothing and stops.
- **Residual ledger** — each composition prediction logs `predicted − measured` so a model that is
  systematically off (`predictionBias`) is visible over time.

## Skills (the drivers, in `.claude/skills/`)

| Skill | Layer | What it does |
|-------|-------|--------------|
| `eval-sweep` | 1 | A/B prompt variants of one atom; adaptive sweep → winner + 4-state verdict |
| `model-ladder` | 2 | Climb haiku→sonnet→opus; stop at the cheapest tier that clears the bar |
| `tier-ladder` | 2 | Cheapest tier that *ties* opus for one atom on a non-saturated eval |
| `eval-writing-styles` | 1 | caveman/terse/formal/bullet as an eval axis; Pareto over quality × tokens |
| `compare-compositions` | 3 | Different topologies over the same atoms on a quality × cost frontier |
| `run-composition` | 3 | Run a typed composition end-to-end; report Δ_predicted |
| `assemble-tier` | 3 | Cheapest model-heterogeneous composition that ties all-opus, escalating on loss |
| `package-composition` | 4 | Render a measured composition into one portable pure-prose `SKILL.md` |
| `test-packaged-skills` | 5 | E2E: agent follows packaged prose → scorer → assertions + stamped bar |

## Source layout (`src/`)

| Module | Purpose |
|--------|---------|
| `core/` | Combinators (`seq`/`fanout`/`fanin`/`delegate`), `compose()` typed wiring, `emit` (generates `patterns/*.js`), contracts, `grade`, `prediction` (Δ_predicted), `skill` |
| `scorer/` | Deterministic scorer: `score`, `assertions`, `brief-metrics`, CLI |
| `sweep/` | Adaptive sweep, alpha-spending, saturation, `reconcile` provenance gate, tier ladder, verdict, residual |
| `compose-eval/` | Composition runner, frontier, pricing, tier-assemble, prediction recording |
| `styles/` | Writing-style axis (caveman/terse/formal/bullet) + token cost-join |
| `strategies/` | Prompt strategies (CoT, few-shot, decomposition, self-consistency, self-critique, …) |
| `skills/` | The atomic skills, each with `variants/*.md` prompts and `evals/<case>/` |
| `compositions/` | Composition definitions: `classify-then-schema`, `research-orchestration` (verify-every-claim), `research-lean-linear` (fast/unverified baseline), `synthesize-reflect`, `synthesize-best-of-n`, `synthesis-frontier`, `verify-claim-sc`, `research/` |
| `packager/` | Render a composition → packaged `SKILL.md` |
| `e2e/` | Packaged-skill E2E runner (dispatch + inline) |
| `ladder/`, `strategy-harvest/`, `build/` | Model-ladder CLI; observational harvest from the ledger; build/typecheck/drift gates |

## Data model

- **`ledger/*.jsonl`** — tracked, append-only, durable run history: `sweeps`, `h2h`, `h2h-runs`,
  `xm-runs`, `frontiers` (and `predictions`, created on the first composition prediction — not present
  until then). Source of truth for observational analysis — never hand-edit.
- **`results/`** — gitignored, disposable per-run output (timestamped dirs).
- **`packaged/`** — tracked shippable `SKILL.md` deliverables (the proof the pipeline produces):
  `classify-then-schema` and `research-orchestration` (live-testable winners) plus
  `research-lean-linear` (the cheap/unverified research baseline — the foil `research-orchestration`
  is measured against; see `experiments/compare/`).
- **`schemas/`** + most of **`patterns/`** — generated by `npm run build` from zod (`schemas`) and
  `src/core/emit.ts` (`patterns`). Do not hand-edit generated files; change the source and rebuild.

## Commands

```bash
npm run typecheck   # tsc --noEmit + workflow-typecheck (the freeze gate)
npm test            # vitest run  (335 tests)
npm run build       # emit schemas + patterns, then esbuild the CLIs into dist/
npm run check-drift # verify generated artifacts match their sources
```

The skills are invoked from a Claude Code session (`Skill("eval-sweep")`, etc.), not from a Python
launcher — this workspace is human-driven. Each skill's `SKILL.md` documents its preconditions,
arguments, and the artifact it writes.

## Where to start

- New here? Read this file, then [CLAUDE.md](CLAUDE.md).
- Want to run an eval? `Skill("eval-sweep")` and follow its `SKILL.md`.
- Want to try a new *evaluation idea*? [`experiments/README.md`](experiments/README.md) → idea backlog.
