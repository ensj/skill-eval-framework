// src/styles/caveman.ts
import { defineStyle } from '../core/style'
export const caveman = defineStyle({
  id: 'caveman', direction: 'prompt',
  instruction:
    'Rewrite as terse as possible: drop articles and filler, use imperative fragments. Keep EVERY ' +
    'semantic constraint, instruction, named entity, and the required output format. Do not add or ' +
    'remove any requirement.',
  description: 'Maximal prompt compression for context saving.',
})
