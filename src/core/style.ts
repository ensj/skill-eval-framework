// src/core/style.ts
export type StyleDirection = 'prompt' | 'output'

// A named writing-style transform. `direction` decides what it rewrites: 'prompt' rewrites the base
// prompt (saving shows up as fewer prompt tokens); 'output' shapes the answer (saving shows up as
// fewer output tokens). `instruction` is the rewrite directive handed to the restyle workflow.
export interface Style {
  kind: 'style'
  id: string
  direction: StyleDirection
  instruction: string
  description: string
}

export function defineStyle(s: {
  id: string; direction: StyleDirection; instruction: string; description: string
}): Style {
  return { kind: 'style', ...s }
}
