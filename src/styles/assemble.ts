// src/styles/assemble.ts
import type { MethodResult } from '../core/composition-profile'
import { runCost } from './cost'

export interface StyleRef { id: string; direction: string }
export interface LeaderEntry { variant: string; mean: number; stdev: number; runs: number }
export interface StyleTexts { prompt: string; artifacts: string[] }

// Pure join: one MethodResult per style. quality_* come from the sweep leaderboard (zeroed if the
// style produced no eligible rows); cost_tokens is the unified runCost over the style's frozen prompt
// and its output artifacts. direction is recorded in tags, never branched on for the cost value.
export function assembleMethodResults(
  styles: StyleRef[],
  leaderboard: LeaderEntry[],
  texts: Record<string, StyleTexts>,
): MethodResult[] {
  return styles.map((s) => {
    const lb = leaderboard.find((l) => l.variant === s.id)
    const t = texts[s.id] ?? { prompt: '', artifacts: [] }
    return {
      method: s.id,
      tags: { style: s.id, direction: s.direction },
      quality_mean: lb ? lb.mean : 0,
      quality_stdev: lb ? lb.stdev : 0,
      cost_agents: 1,
      cost_tokens: runCost(t.prompt, t.artifacts),
      runs: lb ? lb.runs : 0,
    }
  })
}
