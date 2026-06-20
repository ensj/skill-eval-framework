import { z } from 'zod'
import { compose } from '../../core/compose'
import { synthesizeBrief, input as synthesizeBriefInput } from '../../skills/synthesize-brief/contract'
import { rankBriefs } from '../../skills/rank-briefs/contract'

// Best-of-N reranking: draft the brief N=3 times independently, then a reranker picks the best.
// The open-ended analog of verify-claim-sc's self-consistency (which majority-votes a categorical
// verdict); here a reranker judges open-ended quality instead. The reranker runs as a `.step` (not
// a fanin) so its scope mapper can pass the original `question` alongside the candidate array —
// a fanin reducer only gets the bare array. Each draft is isolated; only compact briefs return.
type Ctx = z.infer<typeof synthesizeBriefInput>

export const synthesizeBestOfN = compose<Ctx>()
  .fanout('candidates', synthesizeBrief, (s) =>
    Array.from({ length: 3 }, () => ({
      question: s.ctx.question,
      today: s.ctx.today,
      verified_claims: s.ctx.verified_claims,
    })),
  )
  .step('best', rankBriefs, (s) => ({ question: s.ctx.question, candidates: s.candidates }))
  .build()
