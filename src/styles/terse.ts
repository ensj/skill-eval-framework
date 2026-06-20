// src/styles/terse.ts
import { defineStyle } from '../core/style'
export const terse = defineStyle({
  id: 'terse', direction: 'prompt',
  instruction:
    'Rewrite concisely in grammatical sentences: cut redundancy and hedging, keep all instructions, ' +
    'constraints, and the output format intact.',
  description: 'Mild prompt compression that preserves prose.',
})
