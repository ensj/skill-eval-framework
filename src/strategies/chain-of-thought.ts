import { defineStrategy } from '../core/strategy'
export const chainOfThought = defineStrategy({
  id: 'chain-of-thought', type: 'reasoning', slot: 20,
  fragment: 'Think step by step before giving your final answer.',
  description: 'Elicit intermediate reasoning before the answer.',
})
