import type { SelfTest } from '../packager/render'

export interface ParsedPackagedSkill {
  name: string
  description: string
  procedure: string
  selfTest: SelfTest
}

// Text between a `## Heading` and the next top-level `## ` heading (or end of file).
function section(md: string, heading: string): string {
  const start = md.indexOf(heading)
  if (start < 0) return ''
  const after = start + heading.length
  const next = md.indexOf('\n## ', after)
  return md.slice(after, next < 0 ? undefined : next)
}

export function parsePackagedSkill(md: string): ParsedPackagedSkill {
  const fm = /^---\n([\s\S]*?)\n---/.exec(md)
  if (!fm) throw new Error('missing frontmatter')
  const name = (/^name:\s*(.+)$/m.exec(fm[1]!)?.[1] ?? '').trim()
  const description = (/^description:\s*(.+)$/m.exec(fm[1]!)?.[1] ?? '').trim()
  const procedure = section(md, '## Procedure').trim()
  const block = /```json\n([\s\S]*?)\n```/.exec(section(md, '## Self-test (evals)'))
  if (!block) throw new Error('missing Self-test JSON block')
  const selfTest = JSON.parse(block[1]!) as SelfTest
  return { name, description, procedure, selfTest }
}

export interface ParsedStep {
  index: number
  alias: string
  isFanout: boolean
  model: string | null      // the model to RUN this step on (run-tier, else calibration model), null if none
  dependsOn: string         // the plain-English dependency clause, verbatim
  prompt: string            // the verbatim step prompt body
}

// The model line is `_Model: <m> — …_`; <m> is the run target (render writes the run-tier first when
// present, else the calibration model). We take the leading token before the em dash.
function parseModelLine(line: string): string | null {
  const m = /^_Model:\s*([^\s—]+)\s*—/.exec(line.trim())
  return m ? m[1]! : null
}

export function parseSteps(procedure: string): ParsedStep[] {
  const lines = procedure.split('\n')
  const heads: number[] = []
  lines.forEach((l, i) => { if (/^###\s+\d+\.\s/.test(l)) heads.push(i) })
  return heads.map((start, h) => {
    const end = h + 1 < heads.length ? heads[h + 1]! : lines.length
    const block = lines.slice(start, end)
    const headM = /^###\s+(\d+)\.\s+(.+?)(\s+·\s+fan out)?\s*$/.exec(block[0]!)!
    const index = Number(headM[1])
    const alias = headM[2]!.trim().toLowerCase()   // render capitalises the alias; lower-case it back
    const isFanout = !!headM[3]
    let model: string | null = null
    let dependsOn = ''
    let bodyStart = 1
    for (let i = 1; i < block.length; i++) {
      const t = block[i]!.trim()
      if (t.startsWith('<!--')) { bodyStart = i + 1; continue }
      if (t.startsWith('_Model:')) { model = parseModelLine(t); bodyStart = i + 1; continue }
      if (t.startsWith('_Depends on:')) { dependsOn = t; bodyStart = i + 1; continue }
      if (t.startsWith('_Fan out:')) { bodyStart = i + 1; continue }
      if (t === '') { bodyStart = i + 1; continue }
      break   // first non-meta, non-blank line begins the prompt body
    }
    const prompt = block.slice(bodyStart).join('\n').trim()
    return { index, alias, isFanout, model, dependsOn, prompt }
  })
}

export function validatePackagedSkill(p: ParsedPackagedSkill): string[] {
  const out: string[] = []
  if (!p.name) out.push('empty name')
  if (!p.procedure) out.push('empty procedure')
  const b = p.selfTest?.bar
  if (!b || (b.value !== null && typeof b.value !== 'number')) out.push('bar.value must be number|null')
  const cases = p.selfTest?.cases
  if (!Array.isArray(cases) || cases.length === 0) {
    out.push('no eval cases')
  } else {
    cases.forEach((c, i) => {
      if (!c.id) out.push(`case ${i}: missing id`)
      if (c.input == null || typeof c.input !== 'object') out.push(`case ${c.id ?? i}: input must be object`)
      if (!c.assertions_yaml || typeof c.assertions_yaml !== 'string') out.push(`case ${c.id ?? i}: empty assertions_yaml`)
    })
  }
  return out
}
