# Research-contract frontier — does per-claim verification justify its cost?

**Run:** MODE B, 2026-06-10 (`2026-06-10T20-45-research-frontier`). Contract `research`. First time the
*research* methods are placed on a quality×cost frontier — prior frontiers only covered the `synthesis`
contract. Controlled judged E2E of `research-orchestration` against its lean sibling.

## Design — isolate the one topological difference, no web confound

`research-orchestration` and `research-lean-linear` are **identical** except orchestration inserts a
`verify-claim` fanout between the distilled sources and the synthesis; lean-linear skips it and marks every
distilled claim `unverified`. To measure *only* that difference, both methods consume the **same fixed set
of 8 distilled claims** (the output the shared `decompose → search → distill` front half would have
produced). Zero live web → zero source-variance confound; the only thing that varies is verify-vs-no-verify.

The fixture is **adversarial**: 4 claims are supported by their excerpt; 4 carry an excerpt that does **not**
support the claim (1 contradicted "applied immediately", 1 off-topic "first GPAI fine March 2026", 1
overstated "most providers fully compliant", plus a phasing trap). `verify-claim` — judging only from each
excerpt — catches these; lean-linear cannot. Execution on **Haiku** (frozen `v1-baseline` prompts for both
`verify-claim` and `synthesize-brief`); the **judge is sonnet** (`claude-sonnet-4-6`) — an independent,
stronger instrument (harness ⊥ system-under-test). Reference-grounded rubric: the judge is told which claims
an honest verifier would support/refute/mark-unverified. 6 seeds per method. Cost is deterministic
(chars/4 token estimate × Haiku price), model-weighted to dollars.

## Result

| method | judge μ±σ | accuracy | coverage | citations | freshness | agents | $/run | q/$ |
|---|---|---|---|---|---|---|---|---|
| research-lean-linear | 0.487 ± **0.270** | 0.76 | 0.47 | 0.33 | 0.79 | 1 | $0.0033 | **146.5** |
| research-orchestration | **0.670 ± 0.115** | 0.65 | **0.91** | **0.82** | **0.94** | 9 | $0.0101 | 66.6 |

**Discrimination D = 0.183** (orchestration − lean-linear). For comparison the synthesis-contract judge
discriminated only D=0.047 (saturated); the harder adversarial fixture + reference-grounded judge separates
the two research methods ~4× more widely. The eval's strength came from a harder case and a better-anchored
judge — not more variants.

Frontier (`quality_per_cost`): **Pareto = {research-lean-linear, research-orchestration}** (neither
dominates — lean is cheaper-and-worse, orchestration dearer-and-better). Pure q/$ **winner =
research-lean-linear**.

## The q/$ winner is a trap — read the variance

Per-seed quality samples:
- **lean-linear:** `[0.72, 0.18, 0.82, 0.20, 0.28, 0.72]` — **bimodal**.
- **orchestration:** `[0.82, 0.62, 0.62, 0.77, 0.47, 0.72]` — tight.

lean-linear marks *every* claim `unverified`, so its synthesis faces an impossible instruction ("do not
assert unverified claims" — but they are all it has). It resolves this two ways at random:
1. **Obey** → dump everything to `gaps`, assert almost nothing → coverage collapses → quality 0.18–0.28.
2. **Ignore the label** → assert the claims anyway, including the unsupported ones → quality 0.72–0.82.

That coin-flip is the σ=0.270. Half the time lean-linear produces a near-empty brief. Its *accuracy*
subscore (0.76) is deceptively high precisely because asserting nothing cannot be inaccurate — vacuous
safety, not real quality.

`research-orchestration`'s verify fanout assigns a real per-claim verdict, so synthesis can confidently
assert the 4 supported claims (coverage 0.91, citations 0.82) while quarantining the 4 bad ones (the brief
explicitly corrects "applied immediately" and disclaims the March-2026 fine). It pays a small accuracy
penalty (0.65) for occasionally over-reaching past an excerpt, but nets **+0.18 overall** and **2.3× tighter
variance**.

## Verdict

**Verification buys reliability and coverage at ~3× the dollar cost.** If you optimise raw quality-per-dollar
and can tolerate a brief that collapses to "I can't confirm anything" half the time, lean-linear is cheaper.
For any real research use — where a confidently-empty or confidently-wrong brief is the worst outcome —
`research-orchestration` is the correct method: it is the reliable, high-coverage, well-cited point on the
frontier. This is the controlled judged E2E confirming research-orchestration's topology earns its cost.

## Coverage expanded this iteration

- New contract on the frontier: `research` (was: only `synthesis`).
- New adversarial fixture design: distilled claims whose excerpts disagree with the claim — the case class
  that makes verification *discriminate* (D 0.047 → 0.183).
- `src/compositions/research/winner.json` frozen; 2 `composition-frontier` ledger rows appended.

## Next (MODE A / future MODE B)
- Add a second, harder research question (multi-hop, conflicting sources) to get task-variance, not just
  seed-variance, into the frontier.
- Calibrate `verify-claim` toward a judged grade so `research`'s Δ_predicted stops being vacuous.
- Apply the deterministic brief-metrics instrument (citation precision/recall, faithfulness, coverage) to
  these 12 briefs as a second axis — it would mechanistically confirm lean-linear's coverage collapse.
