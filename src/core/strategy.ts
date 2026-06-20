export type StrategyType = 'reasoning' | 'discipline' | 'grounding' | 'format' | 'persona'

// A reusable prompt strategy. `fragment` is the prompt text (used by sub-project 2's composition); `slot`
// is its canonical position in an assembled prompt (lower = earlier) — metadata only in sub-project 1.
export interface Strategy {
  kind: 'strategy'
  id: string
  type: StrategyType
  fragment: string
  slot: number
  description: string
}

export function defineStrategy(s: {
  id: string; type: StrategyType; fragment: string; slot: number; description: string
}): Strategy {
  return { kind: 'strategy', ...s }
}
