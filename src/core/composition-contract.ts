import type { z } from 'zod'

// A typed contract for a task family. Method variants are compositions typed to the same I/O; the
// `rubric` is what the llm_judge grades a method's output against during the composition eval.
export interface CompositionContract<I, O> {
  kind: 'composition-contract'
  id: string
  input: z.ZodType<I>
  output: z.ZodType<O>
  rubric: string
}

export function defineCompositionContract<I, O>(c: {
  id: string; input: z.ZodType<I>; output: z.ZodType<O>; rubric: string
}): CompositionContract<I, O> {
  return { kind: 'composition-contract', id: c.id, input: c.input, output: c.output, rubric: c.rubric }
}
