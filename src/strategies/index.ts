import type { Strategy } from '../core/strategy'
import { chainOfThought } from './chain-of-thought'
import { decomposition } from './decomposition'
import { selfCritique } from './self-critique'
import { fewShot } from './few-shot'
import { hardGate } from './hard-gate'
import { ironLaw } from './iron-law'
import { structuredOutput } from './structured-output'
import { selfConsistency } from './self-consistency'

export const STRATEGIES: Strategy[] = [
  chainOfThought, decomposition, selfCritique, fewShot, hardGate, ironLaw, structuredOutput,
  selfConsistency,
]
export const STRATEGY_BY_ID: Record<string, Strategy> =
  Object.fromEntries(STRATEGIES.map((s) => [s.id, s]))
