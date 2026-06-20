import { z } from 'zod'
import { defineSkill } from '../../core/skill'

// The tool/web front-end: turn a query plan into fetched sources. Modeled as a skill so it composes
// with the rest of the pipeline; at run time its agent uses web search/fetch tools.
export const input = z.object({
  search_queries: z.array(z.string().min(1)).min(1),
  freshness: z.enum(['breaking', 'recent', 'stable']),
  today: z.string().min(1),
})
export const output = z.object({
  sources: z.array(z.object({
    title: z.string().min(1),
    url: z.string().min(1),
    published: z.string().optional(),
    content: z.string().min(1),
  })),
})
export type Input = z.infer<typeof input>
export type Output = z.infer<typeof output>
export const searchWeb = defineSkill({
  id: 'search-web', input, output,
  artifacts: [{ name: 'sources.json', schemaRef: 'output' }],
})
