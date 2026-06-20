import { z } from 'zod'
import { defineSkill } from '../../src/core/skill'
import { seq, fanout, fanin, delegate } from '../../src/core/combinators'

const A = defineSkill({ id: 'a', input: z.object({ x: z.string() }), output: z.object({ y: z.number() }) })
const B = defineSkill({ id: 'b', input: z.object({ y: z.number() }), output: z.object({ z: z.boolean() }) })
const Mismatch = defineSkill({ id: 'm', input: z.object({ w: z.string() }), output: z.object({}) })

// OK: A.output {y:number} matches B.input {y:number}
const _ok = seq(A, B)

// @ts-expect-error  A.output {y:number} does NOT match Mismatch.input {w:string}
const _bad = seq(A, Mismatch)

// fanout maps element E -> R, producing E[] -> R[]
const _fo = fanout(A)              // Composition<{x:string}[], {y:number}[]>

// fanin reducer takes a list
const Reducer = defineSkill({ id: 'r', input: z.array(z.object({ y: z.number() })), output: z.object({ s: z.number() }) })
const _fi = fanin(Reducer)

// delegate: all branches share input I and output O; selector key ∈ keyof branches
const Cls = defineSkill({ id: 'c', input: z.object({ q: z.string() }), output: z.object({ kind: z.enum(['p', 'n']) }) })
const P = defineSkill({ id: 'p', input: z.object({ q: z.string() }), output: z.object({ r: z.string() }) })
const N = defineSkill({ id: 'n', input: z.object({ q: z.string() }), output: z.object({ r: z.string() }) })
const Q = defineSkill({ id: 'q', input: z.object({ q: z.string() }), output: z.object({ z: z.number() }) })
const _dg = delegate(Cls, (c) => c.kind, { p: P, n: N })

// @ts-expect-error  selector returns 'x' which is not a key of the branch map
const _dgbad = delegate(Cls, () => 'x' as const, { p: P, n: N })

// @ts-expect-error  branch 'n' is missing (delegate must be exhaustive over the selector's return union)
const _dgMissing = delegate(Cls, (c) => c.kind, { p: P })

// @ts-expect-error  classifier output has no field 'nope'
const _dgBadField = delegate(Cls, (c) => (c.nope ? 'p' : 'n'), { p: P, n: N })

// @ts-expect-error  branch 'n' output {z:number} disagrees with branch 'p' output {r:string}
const _dgBadOut = delegate(Cls, (c) => c.kind, { p: P, n: Q })

// @ts-expect-error  reducer input must be a list (E[])
const _fiBad = fanin(A)
