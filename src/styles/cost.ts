// src/styles/cost.ts
import { estimateTokens } from '../core/tokens'

// The single, uniform cost axis: total tokens per run = prompt tokens + mean output tokens.
// Prompt-side styles shrink the prompt term; output-side styles shrink the output term.
export function promptCost(styledPromptText: string): number {
  return estimateTokens(styledPromptText)
}

export function outputCost(artifactTexts: string[]): number {
  if (!artifactTexts.length) return 0
  return artifactTexts.reduce((sum, t) => sum + estimateTokens(t), 0) / artifactTexts.length
}

export function runCost(styledPromptText: string, artifactTexts: string[]): number {
  return promptCost(styledPromptText) + outputCost(artifactTexts)
}
