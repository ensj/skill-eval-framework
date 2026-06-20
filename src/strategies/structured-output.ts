import { defineStrategy } from '../core/strategy'
export const structuredOutput = defineStrategy({
  id: 'structured-output', type: 'format', slot: 40,
  fragment: 'Return your answer in exactly the specified structured shape, with no extra prose.',
  description: 'Constrain the output to a fixed structure.',
})
