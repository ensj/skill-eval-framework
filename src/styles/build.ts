// src/styles/build.ts
import type { Style } from '../core/style'

const RESPONSE_STYLE_HEADER = '\n\n## Response style\n'

// Builds the styled prompt for the DETERMINISTIC directions only:
//   - baseline           -> the base prompt verbatim (the frontier's reference point)
//   - any output-side    -> base prompt + an appended response-style instruction
// Prompt-side rewriting is non-deterministic (needs an LLM) and is done in restyle.workflow.ts;
// calling this with a prompt-side, non-baseline style is a programming error.
export function buildStyledPrompt(
  basePrompt: string,
  style: Pick<Style, 'id' | 'direction' | 'instruction'>,
): string {
  if (style.id === 'baseline') return basePrompt
  if (style.direction === 'output') return basePrompt + RESPONSE_STYLE_HEADER + style.instruction
  throw new Error(`buildStyledPrompt: '${style.id}' is prompt-side; rewrite it with the restyle workflow`)
}
