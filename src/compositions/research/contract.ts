import { z } from 'zod'
import { defineCompositionContract } from '../../core/composition-contract'
import { output as briefOutput } from '../../skills/synthesize-brief/contract'

// Input every research method takes; output is the synthesize-brief shape (the methods' final step).
export const input = z.object({ question: z.string().min(1), today: z.string().min(1) })

export const research = defineCompositionContract({
  id: 'research',
  input,
  output: briefOutput,
  rubric: [
    'Grade this research brief against the question on four axes, each in [0,1]:',
    '- accuracy: claims are supported by their cited sources, no contradiction',
    '- coverage: addresses every part of the question, no major gap',
    '- citations: claims carry credible source urls',
    '- freshness: sources are recent enough for the question',
    'Return JSON: { "subscores": { "accuracy": <0-1>, "coverage": <0-1>, "citations": <0-1>, "freshness": <0-1> }, "justification": "<one sentence>" }.',
    'Do NOT compute an overall score — the harness aggregates the subscores numerically.',
  ].join('\n'),
})
