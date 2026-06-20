import { z } from 'zod'
import { compose } from '../../core/compose'
import { synthesizeBrief, input as synthesizeBriefInput } from '../../skills/synthesize-brief/contract'
import { reflectRevise } from '../../skills/reflect-revise/contract'

// Reflection topology: synthesize a draft brief, then hand it to a FRESH reviewer (reflect-revise)
// that critiques it against the question and rewrites it. The two steps run in separate agent
// contexts — the reviewer is not anchored on the drafter's reasoning, which is the point of a
// reflection pass (vs. the in-response self-critique strategy). Quality lift at ~2× synthesis cost
// — a new point for the quality×cost frontier next to single-shot synthesize.
type Ctx = z.infer<typeof synthesizeBriefInput>

export const synthesizeReflect = compose<Ctx>()
  .step('draft', synthesizeBrief, (s) => ({
    question: s.ctx.question,
    today: s.ctx.today,
    verified_claims: s.ctx.verified_claims,
  }))
  .step('final', reflectRevise, (s) => ({ question: s.ctx.question, draft: s.draft }))
  .build()
