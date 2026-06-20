import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TupleScore } from './score'

// Provenance: the CLI leaves its result ON DISK next to the artifacts it scored, so the post-run
// reconcile gate can compare what the scoring agent RELAYED against what the scorer actually said.
export function writeScoreArtifact(dir: string, ts: TupleScore): void {
  writeFileSync(join(dir, 'score.json'), JSON.stringify(ts, null, 2) + '\n')
}
