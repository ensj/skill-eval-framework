import { scoreTuple } from './score'
import { writeScoreArtifact } from './cli-io'

// Usage: node dist/scorer/cli.js <tuple-dir> <assertions.yaml>
// Emits the TupleScore as JSON to stdout. Exit 0 always (the score is the signal).
const [dir, assertionsPath] = process.argv.slice(2)
if (!dir || !assertionsPath) {
  process.stderr.write('usage: cli.js <tuple-dir> <assertions.yaml>\n')
  process.exit(2)
}
try {
  const ts = scoreTuple(dir, assertionsPath)
  writeScoreArtifact(dir, ts)
  process.stdout.write(JSON.stringify(ts, null, 2) + '\n')
} catch (err: any) {
  // Emit a parseable JSON error (not a raw stack trace) so the sweep's scorer subagent
  // can report a missing/malformed assertions file instead of crashing opaquely.
  process.stdout.write(JSON.stringify({ error: String((err && err.message) || err) }) + '\n')
  process.exit(1)
}
