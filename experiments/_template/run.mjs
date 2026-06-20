// <experiment-name> — runner stub.
//
// An experiment is a self-contained Node script (or a Workflow invocation) that runs both arms over
// a FIXED fixture, scores each with the deterministic instrument AND the blind judge, captures cost,
// and persists rows to this dir (and optionally appends to ../../ledger/<name>.jsonl).
//
// Import reusable machinery from the core via relative paths — never the other way around.
// e.g.  import { scoreBrief } from '../../src/scorer/brief-metrics.ts'  (run with `tsx`),
//        or shell out to a built CLI in ../../dist/.
//
// Keep the corpus fixed and tag every row with judge_model + a version string so the analyzer never
// pools incompatible runs.

console.error('run.mjs: replace this stub with the experiment runner. See ../README.md for the shape.');
process.exit(1);
