import { defineStrategy } from '../core/strategy'
export const fewShot = defineStrategy({
  id: 'few-shot', type: 'grounding', slot: 30,
  fragment: 'Here are worked examples of correct input-output pairs to follow.',
  description: 'Provide exemplars of the desired behavior.',
})
