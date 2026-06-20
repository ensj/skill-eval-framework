// src/styles/baseline.ts
import { defineStyle } from '../core/style'
export const baseline = defineStyle({
  id: 'baseline', direction: 'prompt',
  instruction: 'Return the prompt unchanged.',
  description: 'Identity. The un-styled reference point on the frontier.',
})
