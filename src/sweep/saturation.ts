// Eval-quality (anti-saturation) core. PURE, IMPORT-FREE, `function`-declared for safe inlining
// beside aggregate.ts/sequential.ts. Defines its own `mean`.
export interface Row { variant: string; case: string; seed: number; score: number }
export type CaseClass = 'floor' | 'ceiling' | 'discriminating'
export interface CaseInfo { case: string; pValue: number; stdev: number; discrimination: number; class: CaseClass }
export interface SaturationVerdict { saturated: boolean; informativeCases: number; reasons: string[] }

function satMean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 }
function satStdev(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = satMean(xs)
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}

// Floor/ceiling under CONTINUOUS scoring: a case is ceiling when its mean is near 1 AND it barely
// varies (resp. floor near 0). The old pure pass-rate thresholds (0.0001/0.9999) were binary
// semantics — continuous judge scores never hit them, so inconclusive_saturated was dead.
// Binary sweeps are unchanged: an all-1.0 case has mean 1, stdev 0 → ceiling.
export function perCaseInfo(rows: Row[], opts: { floor?: number; ceiling?: number; stdevMax?: number } = {}): CaseInfo[] {
  const floor = opts.floor ?? 0.05, ceiling = opts.ceiling ?? 0.95, stdevMax = opts.stdevMax ?? 0.05
  const variants = [...new Set(rows.map((r) => r.variant))]
  const vMean = new Map<string, number>()
  for (const v of variants) vMean.set(v, satMean(rows.filter((r) => r.variant === v).map((r) => r.score)))
  const overall = satMean([...vMean.values()])
  const strong = variants.filter((v) => (vMean.get(v) ?? 0) >= overall)
  const weak = variants.filter((v) => (vMean.get(v) ?? 0) < overall)
  const cases = [...new Set(rows.map((r) => r.case))]
  return cases.map((c) => {
    const cr = rows.filter((r) => r.case === c)
    const scores = cr.map((r) => r.score)
    const pValue = satMean(scores)
    const sd = satStdev(scores)
    const caseScore = (vs: string[]) => satMean(vs.flatMap((v) => cr.filter((r) => r.variant === v).map((r) => r.score)))
    const discrimination = (strong.length && weak.length) ? caseScore(strong) - caseScore(weak) : 0
    const klass: CaseClass =
      pValue <= floor && sd < stdevMax ? 'floor'
      : pValue >= ceiling && sd < stdevMax ? 'ceiling'
      : 'discriminating'
    return { case: c, pValue, stdev: sd, discrimination, class: klass }
  })
}

export function saturationVerdict(info: CaseInfo[]): SaturationVerdict {
  const informativeCases = info.filter((i) => i.class === 'discriminating').length
  const saturated = informativeCases === 0
  const ceil = info.filter((i) => i.class === 'ceiling').length
  const flr = info.filter((i) => i.class === 'floor').length
  const reasons = saturated ? [`0 discriminating cases (${ceil} ceiling, ${flr} floor) — harden cases`] : []
  return { saturated, informativeCases, reasons }
}
