// src/styles/bullet.ts
import { defineStyle } from '../core/style'
export const bullet = defineStyle({
  id: 'bullet', direction: 'output',
  instruction: 'Write the answer as a flat bullet list. No prose paragraphs.',
  description: 'Output-side: terse bullets.',
})
