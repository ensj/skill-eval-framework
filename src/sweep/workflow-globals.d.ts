// Ambient globals provided by the Workflow/ultracode runtime. Authoring-time types only.
export {}
declare global {
  interface AgentOpts { label?: string; phase?: string; schema?: object; model?: string }
  function agent(prompt: string, opts?: AgentOpts): Promise<any>
  function parallel(thunks: Array<() => Promise<any>>): Promise<any[]>
  function pipeline(items: any[], ...stages: Array<(prev: any, item: any, i: number) => any>): Promise<any[]>
  function phase(title: string): void
  function log(message: string): void
  const args: any
  const budget: { total: number | null; spent: () => number; remaining: () => number }
  function mean(xs: number[]): number
  function stdev(xs: number[]): number
  function buildLeaderboard(rows: any[], ids: string[], expected: number): any[]
  function selectWinner(lb: any[], ceiling: number): any
  function discrimination(lb: any[]): number
  function caseHasSpread(rows: any[]): boolean
  function grade(lb: any[], rows: any[]): { grade: string; discrimination: number; winnerMean: number; reasons: string[] }
  // Adaptive-sweep cores inlined at build (merge.ts / saturation.ts / sequential.ts / verdict.ts).
  function mergeTupleScore(det: { score: number | null; pendingJudges: boolean; judgeCount: number }, judged: Array<{ pass: boolean }>): number
  function perCaseInfo(rows: any[], opts?: { floor?: number; ceiling?: number }): any[]
  function saturationVerdict(info: any[]): { saturated: boolean; informativeCases: number; reasons: string[] }
  function decide(inp: any): { outcome: string; ci: { lo: number; hi: number; halfWidth: number; meanDiff: number } | null; top: string | null; runnerUp: string | null }
  function fnv1a(s: string): string
  function verdictRecord(inp: any): any
  function nextRoundOverBudget(g: { total: number | null; remaining: number; spentThisRun: number; tuplesAttempted: number; tuplesPerRound: number }): boolean
  // Tier-equivalence cores inlined at build (tier-ladder.ts via @@INLINE_TIER_LADDER@@).
  function tierVerdict(outcome: string, decideTop: string | null, tier: string, topTier: string): string
  function selectTier(orderedCheaperTiers: string[], saturatedAtTop: boolean, verdictByTier: Record<string, string>, topTier: string): { status: string; certifiedTier: string | null }
}
