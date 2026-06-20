// Pure mapper: adaptive-sweep outcome + stats -> persisted v2 winner record. Import-free so it can
// be inlined into the sweep. The grade enum is retained (admission consumes it); the outcome is the
// richer signal. muCeiling mirrors aggregate.ts DEFAULT_GRADE_THRESHOLDS.muCeiling (0.85).
// Hardening-3: inconclusive_saturated -> 'saturated' and underpowered -> 'underpowered' so eval
// failure is not conflated with skill failure. Admission still requires 'calibrated'.
export type Outcome = 'winner' | 'tie' | 'inconclusive_saturated' | 'underpowered'
export interface VerdictInput {
  variant: string; run_id: string; score: number; stdev: number; frozen_at: string
  reference_model: string;
  // Judge provenance: the model that resolved llm_judge rubrics. 'session-default' marks an
  // unpinned run (pre-hardening-3 behavior) so it is at least visible in the record.
  judge_model: string
  discrimination: number; n_final: number
  // nPairs = effective n behind the interval (matched case#seed pairs); 0 marks a degenerate CI.
  ci: { lo: number; hi: number; halfWidth: number; nPairs?: number }
  outcome: Outcome
}
export interface VerdictRecord extends VerdictInput {
  grade: 'rejected' | 'saturated' | 'underpowered' | 'discriminating' | 'calibrated'
  verdict_schema: 2
}

export function verdictRecord(inp: VerdictInput): VerdictRecord {
  const muCeiling = 0.85
  let grade: VerdictRecord['grade']
  if (inp.outcome === 'winner') grade = inp.score > 0 && inp.score <= muCeiling ? 'calibrated' : 'discriminating'
  else if (inp.outcome === 'tie') grade = 'discriminating'
  // Hardening-3: "the eval can't measure this" and "the budget ran out" are NOT evidence the
  // skill adds nothing — they get their own grades. Admission still requires 'calibrated'.
  else if (inp.outcome === 'inconclusive_saturated') grade = 'saturated'
  else grade = 'underpowered'
  return { ...inp, grade, verdict_schema: 2 }
}
