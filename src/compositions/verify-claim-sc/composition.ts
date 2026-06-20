import { z } from 'zod'
import { compose } from '../../core/compose'
import { verifyClaim, input as verifyClaimInput } from '../../skills/verify-claim/contract'
import { majorityVerdict } from '../../skills/majority-verdict/contract'

// Self-consistency over verify-claim (Wang et al. 2022): run the verifier N=5 times independently on
// the SAME claim, then take the consensus. A new TOPOLOGY — fanout the same input, fanin a majority
// reducer — distinct from the wide-over-sources fanout in research-orchestration. Context stays
// bounded: each sample runs in isolation and returns only its compact verdict.
//
// N is the literal 5 in the fanout mapper below: compose inlines mapper.toString() into the frozen
// JS, so the count must be a literal, not a closed-over constant.
type Ctx = z.infer<typeof verifyClaimInput>

export const verifyClaimSc = compose<Ctx>()
  .fanout('samples', verifyClaim, (s) =>
    Array.from({ length: 5 }, () => ({ claim: s.ctx.claim, evidence: s.ctx.evidence })),
  )
  .fanin('consensus', majorityVerdict, (s) => s.samples)
  .build()
