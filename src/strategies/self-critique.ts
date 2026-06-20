import { defineStrategy } from '../core/strategy'
export const selfCritique = defineStrategy({
  id: 'self-critique', type: 'reasoning', slot: 22,
  fragment: 'Draft an answer, then critique it for errors and revise before finalizing.',
  description: 'Draft-critique-revise loop within one response.',
})
