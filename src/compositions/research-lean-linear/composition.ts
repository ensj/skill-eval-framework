import { compose } from '../../core/compose'
import { decomposeQuestion } from '../../skills/decompose-question/contract'
import { searchWeb } from '../../skills/search-web/contract'
import { distillSource } from '../../skills/distill-source/contract'
import { synthesizeBrief } from '../../skills/synthesize-brief/contract'

// Lean-linear research method (the cheap end of the frontier): no verification fanout. Distilled claims
// go straight to synthesis marked `unverified`, with the distillate's relevance as confidence.
export const researchLeanLinear = compose<{ question: string; today: string }>()
  .describe('Use when you need a fast, cited answer to a research question and can accept unverified claims — the cheap end of the research quality/cost frontier.')
  .step('plan', decomposeQuestion, (s) => ({ question: s.ctx.question, today: s.ctx.today }))
  .step('search', searchWeb, (s) => ({
    search_queries: s.plan.search_queries,
    freshness: s.plan.freshness,
    today: s.ctx.today,
  }))
  .fanout('distillates', distillSource, (s) => s.search.sources.map((src) => ({ question: s.ctx.question, source: src })))
  .step('brief', synthesizeBrief, (s) => ({
    question: s.ctx.question,
    today: s.ctx.today,
    verified_claims: s.distillates
      .filter((d) => d.relevant)
      .flatMap((d) => d.claims.map((c) => ({
        claim: c.text,
        verdict: 'unverified' as const,
        confidence: d.relevance,
        citations: [d.url],
      }))),
  }))
  .build()
