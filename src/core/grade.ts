import { existsSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import type { Grade } from '../sweep/aggregate'

export const ciSchema = z.object({ lo: z.number(), hi: z.number(), halfWidth: z.number() })

// outcome -> grades that verdictRecord (src/sweep/verdict.ts) can actually emit; any other
// pairing means the record was hand-edited or fabricated.
const GRADES_BY_OUTCOME: Record<string, ReadonlyArray<string>> = {
  winner: ['calibrated', 'discriminating'],
  tie: ['discriminating'],
  inconclusive_saturated: ['saturated', 'rejected'],   // 'rejected' = legacy pre-hardening-3
  underpowered: ['underpowered', 'rejected'],          // 'rejected' = legacy pre-hardening-3
}

export const winnerRecordSchema = z.object({
  variant: z.string(),
  run_id: z.string(),
  score: z.number(),
  stdev: z.number(),
  frozen_at: z.string(),
  // Lenient v1: the earliest committed records (e.g. classify-text) predate grading and lack
  // these three. Absent grade = ungraded v1 — it parses, but admission treats it as uncalibrated.
  // verdict_schema 2 records must carry all three (refine below keeps v2 strict).
  reference_model: z.string().optional(),
  judge_model: z.string().optional(),   // judge provenance (hardening-3); absent on older records
  discrimination: z.number().optional(),
  // `score` IS the winning variant's mean (μ*); no separate winner_mean field (single source).
  grade: z.enum(['rejected', 'saturated', 'underpowered', 'discriminating', 'calibrated']).optional(),
  // --- v2 (adaptive verdict). Absent verdict_schema => legacy v1 record, still honored. ---
  verdict_schema: z.literal(2).optional(),
  outcome: z.enum(['winner', 'tie', 'inconclusive_saturated', 'underpowered']).optional(),
  ci: ciSchema.optional(),
  n_final: z.number().optional(),
}).refine(
  (r) => r.verdict_schema !== 2 || (r.outcome !== undefined && r.ci !== undefined && r.n_final !== undefined
    && r.grade !== undefined && r.reference_model !== undefined && r.discrimination !== undefined),
  { message: 'verdict_schema 2 requires outcome, ci, n_final, grade, reference_model, and discrimination' },
).refine(
  (r) => r.outcome === undefined || r.grade === undefined || GRADES_BY_OUTCOME[r.outcome]!.includes(r.grade),
  { message: "outcome/grade inconsistent (e.g. outcome 'underpowered' cannot carry grade 'calibrated')" },
)
export type WinnerRecord = z.infer<typeof winnerRecordSchema>

// Composition frontier record — compare-compositions writes these to src/compositions/*/winner.json.
// A different artifact from a skill winner: it ranks METHODS on a quality×cost frontier.
export const frontierRecordSchema = z.object({
  contract_id: z.string(),
  run_id: z.string(),
  winner: z.string(),
  pareto: z.array(z.string()),
  dominated: z.array(z.string()).optional(),
  frozen_at: z.string(),
}).refine((r) => r.pareto.includes(r.winner), { message: 'winner must appear on its own pareto frontier' })
export type FrontierRecord = z.infer<typeof frontierRecordSchema>

// Every committed winner.json parses through here: skill records (v1 lenient / v2 strict) and
// composition frontier records, discriminated by `contract_id`.
export function parseWinnerRecord(raw: unknown): WinnerRecord | FrontierRecord {
  if (raw !== null && typeof raw === 'object' && 'contract_id' in raw) return frontierRecordSchema.parse(raw)
  return winnerRecordSchema.parse(raw)
}

// Load + shape-validate a SKILL winner.json. Absent file => undefined (uncalibrated); malformed
// file => hard error naming the path (raw JSON.parse + `as any` is how admission read garbage
// silently). This validates SHAPE only — the admission DECISION stays warning-only in build.ts.
export function readSkillWinner(path: string): WinnerRecord | undefined {
  if (!existsSync(path)) return undefined
  let rec: WinnerRecord | FrontierRecord
  try {
    rec = parseWinnerRecord(JSON.parse(readFileSync(path, 'utf8')))
  } catch (err: any) {
    throw new Error(`malformed winner record ${path}: ${String(err?.message ?? err)}`)
  }
  if ('contract_id' in rec) {
    throw new Error(`${path}: composition frontier record where a skill winner record was expected`)
  }
  return rec
}

// Composition admission: every step skill must be grade 'calibrated'.
// Returns human-readable violation messages; empty array means all steps pass.
export function admissionViolations(
  steps: ReadonlyArray<{ skillId: string }>,
  winners: Readonly<Record<string, { grade?: Grade } | undefined>>,
): string[] {
  const out: string[] = []
  for (const s of steps) {
    const w = winners[s.skillId]
    if (!w) { out.push(`${s.skillId}: no winner.json (uncalibrated)`); continue }
    if (w.grade !== 'calibrated') out.push(`${s.skillId}: grade '${w.grade ?? 'ungraded (v1)'}' (need 'calibrated')`)
  }
  return out
}

// Non-blocking: a calibrated winner stamped under the legacy (v1) grading predates the adaptive
// pipeline. Admission still honors it, but the build surfaces a warning so it can be re-graded.
export function admissionWarnings(
  steps: ReadonlyArray<{ skillId: string }>,
  winners: Readonly<Record<string, { grade?: Grade; verdict_schema?: number } | undefined>>,
): string[] {
  const out: string[] = []
  for (const s of steps) {
    const w = winners[s.skillId]
    if (w && w.grade === 'calibrated' && w.verdict_schema !== 2) {
      out.push(`${s.skillId}: calibrated under v1 grading (pre-adaptive); re-grade to v2 when convenient`)
    }
  }
  return out
}
