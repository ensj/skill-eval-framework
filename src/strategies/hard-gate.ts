import { defineStrategy } from '../core/strategy'
export const hardGate = defineStrategy({
  id: 'hard-gate', type: 'discipline', slot: 50,
  fragment: 'You MUST NOT proceed unless the precondition holds. If it does not, STOP and report why.',
  description: 'A blocking precondition that halts the task when unmet.',
})
