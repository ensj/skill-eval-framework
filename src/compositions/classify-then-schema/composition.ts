import { compose } from '../../core/compose'
import { classifyText } from '../../skills/classify-text/contract'
import { designOutputSchema } from '../../skills/design-output-schema/contract'

export const classifyThenSchema = compose<{ text: string }>()
  .describe('Use when you need to classify a piece of text and design a JSON output schema for a structured response to it.')
  .step('classify', classifyText,       (s) => ({ text: s.ctx.text }))
  .step('schema',   designOutputSchema, (s) => ({ category: s.classify.category, text: s.ctx.text }))
  .build()
