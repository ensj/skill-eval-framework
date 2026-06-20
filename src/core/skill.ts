import type { z } from 'zod'

export interface ArtifactSpec {
  name: string
  schemaRef?: 'output'   // validate this artifact against the output schema
}

export interface Skill<I, O> {
  kind: 'skill'
  id: string
  input: z.ZodType<I>
  output: z.ZodType<O>
  artifacts: ArtifactSpec[]
}

export function defineSkill<I, O>(s: {
  id: string
  input: z.ZodType<I>
  output: z.ZodType<O>
  artifacts?: ArtifactSpec[]
}): Skill<I, O> {
  return { kind: 'skill', id: s.id, input: s.input, output: s.output, artifacts: s.artifacts ?? [] }
}
