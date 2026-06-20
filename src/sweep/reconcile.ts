import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scoreTuple } from '../scorer/score'
import { mergeTupleScore, type JudgeVerdict } from './merge'

// Provenance gate for agent-relayed scores (hardening-3). The sweep's Score-phase agent runs the
// scorer CLI and relays its JSON; a transcription error or fabrication was previously
// indistinguishable from a real score. Here every returned row is recomputed FROM DISK:
// deterministic assertions re-run, judge values re-read from the judge.json the scoring agent
// wrote. A relayed score that disk cannot reproduce fails the run.
//
// Scope of the guarantee: the DETERMINISTIC part is fabrication-proof (recomputed, never trusted),
// and the relayed merge must be bit-consistent with the recorded judge values. The gate cannot
// prove the judge values themselves are honest — judge.json is written by the same agent that
// judged. Judge honesty is bounded separately (pinned judge_model, blinded tuple dirs).
export interface SweepRow {
  variant: string; case: string; seed: number; score: number
  dir?: string; assertions_path?: string
}
export interface ReconcileReport { checked: number; failures: string[] }

export function reconcileRows(rows: SweepRow[]): ReconcileReport {
  const failures: string[] = []
  for (const r of rows) {
    const where = `${r.variant}/${r.case}#${r.seed}`
    if (typeof r.dir !== 'string' || typeof r.assertions_path !== 'string') {
      failures.push(`${where}: row lacks dir/assertions_path provenance fields`)
      continue
    }
    let ts: ReturnType<typeof scoreTuple>
    try { ts = scoreTuple(r.dir, r.assertions_path) } catch (err: any) {
      failures.push(`${where}: rescore failed: ${String(err?.message ?? err)}`)
      continue
    }
    let judged: JudgeVerdict[] = []
    if (ts.judge_deferred.length > 0) {
      const judgePath = join(r.dir, 'judge.json')
      if (!existsSync(judgePath)) {
        failures.push(`${where}: ${ts.judge_deferred.length} judge(s) deferred but no judge.json on disk`)
        continue
      }
      try { judged = JSON.parse(readFileSync(judgePath, 'utf8')) } catch (err: any) {
        failures.push(`${where}: malformed judge.json: ${String(err?.message ?? err)}`)
        continue
      }
      if (!Array.isArray(judged)) {
        failures.push(`${where}: malformed judge.json: expected an array, got ${typeof judged}`)
        continue
      }
    }
    let recomputed: number
    try {
      recomputed = mergeTupleScore(
        { score: ts.score, pendingJudges: ts.pending_judges, judgeCount: ts.judge_deferred.length },
        judged,
      )
    } catch (err: any) {
      failures.push(`${where}: merge failed: ${String(err?.message ?? err)}`)
      continue
    }
    if (!(Math.abs(recomputed - r.score) <= 1e-9)) {
      failures.push(`${where}: relayed ${r.score} != recomputed ${recomputed} (${r.dir})`)
    }
  }
  return { checked: rows.length, failures }
}
