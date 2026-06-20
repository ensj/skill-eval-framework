import { defineStrategy } from '../core/strategy'
export const selfConsistency = defineStrategy({
  id: 'self-consistency', type: 'reasoning', slot: 24,
  fragment: 'Reason independently several times and report the answer the majority of attempts agree on.',
  description: 'Sample multiple independent reasoning paths and take the consensus answer (Wang et al. 2022).',
})
