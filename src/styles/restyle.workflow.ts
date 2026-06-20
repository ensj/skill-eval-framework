/// <reference path="../sweep/workflow-globals.d.ts" />
// Rewrites a base prompt into each PROMPT-SIDE writing style and freezes each to disk. All inputs
// arrive via `args`: { base_prompt, styles: [{id, direction, instruction}], run_dir }. Deterministic
// styles (baseline + output-side) are NOT handled here — the variants CLI builds those. Emitted to
// patterns/restyle.js by the build; uses only Workflow runtime globals (no imports).

export const meta = {
  name: 'restyle',
  description: 'Rewrite a base prompt into each prompt-side writing style; freeze each to disk.',
  phases: [{ title: 'Restyle' }],
}

const A = typeof args === 'string' ? JSON.parse(args) : args
const { base_prompt, styles, run_dir } = A

phase('Restyle')
const promptSide = styles.filter((s: any) => s.direction === 'prompt' && s.id !== 'baseline')

const frozen = await parallel(promptSide.map((s: any) => async () => {
  const path = `${run_dir}/${s.id}/prompt.txt`
  await agent(
    `Rewrite the PROMPT below in this writing style, then write ONLY the rewritten prompt ` +
    `(no commentary, no code fences) to the file ${path}.\n` +
    `Style: ${s.instruction}\n` +
    `Preserve every instruction, constraint, named entity, and the required output format. ` +
    `Do not add or drop any requirement.\n\n` +
    `## PROMPT TO REWRITE\n${base_prompt}`,
    { label: `restyle:${s.id}`, phase: 'Restyle' },
  )
  return { style: s.id, prompt_path: path }
}))

log(`restyled ${frozen.length} prompt-side style(s)`)
return { frozen }
