import { defineStrategy } from '../core/strategy'
export const decomposition = defineStrategy({
  id: 'decomposition', type: 'reasoning', slot: 21,
  fragment: 'Break the task into sub-parts and address each in turn.',
  description: 'Split the problem into sub-problems solved separately.',
})
