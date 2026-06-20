import { z } from 'zod'
import { defineSkill } from '../../core/skill'
import { output as briefOutput } from '../synthesize-brief/contract'

// Reflection pass (Reflexion-lite): a FRESH reviewer critiques a draft brief against the question
// and returns an improved brief. Distinct from the in-response `self-critique` strategy — here the
// critique happens in a separate agent/context, which is the topology's whole point. Output reuses
// the synthesize-brief shape (single source) so it slots in wherever a brief is expected.
export const input = z.object({
  question: z.string().min(1),
  draft: briefOutput,
})
export const output = briefOutput
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const reflectRevise = defineSkill({
  id: 'reflect-revise', input, output,
  artifacts: [{ name: 'brief.json', schemaRef: 'output' }],
})
