import { compose } from '../../core/compose'
import { decomposeQuestion } from '../../skills/decompose-question/contract'
import { searchWeb } from '../../skills/search-web/contract'
import { distillSource } from '../../skills/distill-source/contract'
import { verifyClaim } from '../../skills/verify-claim/contract'
import { synthesizeBrief } from '../../skills/synthesize-brief/contract'

// Accurate, up-to-date research without overloading context. The two fanout stages are the context
// savers: each source and each claim is processed in an ISOLATED agent that returns only a compact
// distillate, so the orchestrator's context grows with the number of sources/claims, not with the
// total size of the pages. Every stage's mapper reads the running scope ({ ctx, ...prior }), which
// is what lets the final synthesis still see the original question while consuming reshaped arrays.
export const researchOrchestration = compose<{ question: string; today: string }>()
  .describe('Use when you need an accurate, current, cited answer to a research question and want every claim verified against its source before it is asserted.')
  // 1. one question -> focused queries + a freshness signal
  .step('plan', decomposeQuestion, (s) => ({ question: s.ctx.question, today: s.ctx.today }))
  // 2. queries -> fetched sources (web tool step)
  .step('search', searchWeb, (s) => ({
    search_queries: s.plan.search_queries,
    freshness: s.plan.freshness,
    today: s.ctx.today,
  }))
  // 3. fan out: distill each source in isolation -> compact, citable claims
  .fanout('distillates', distillSource, (s) => s.search.sources.map((src) => ({ question: s.ctx.question, source: src })))
  // 4. fan out: verify each extracted claim against its own source (reshape distillates -> claims)
  .fanout('verdicts', verifyClaim, (s) =>
    s.distillates
      .filter((d) => d.relevant)
      .flatMap((d) => d.claims.map((c) => ({
        claim: c.text,
        evidence: [{ url: d.url, excerpt: c.text, published: d.published }],
      }))),
  )
  // 5. synthesize a cited brief from the verified claims (still has the original question via ctx)
  .step('brief', synthesizeBrief, (s) => ({
    question: s.ctx.question,
    today: s.ctx.today,
    verified_claims: s.verdicts.map((v) => ({
      claim: v.claim,
      verdict: v.verdict,
      confidence: v.confidence,
      citations: v.citations,
    })),
  }))
  .build()
