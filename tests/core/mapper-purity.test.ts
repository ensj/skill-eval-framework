import { test, expect } from 'vitest'
import { freeIdentifiers, assertPureMapper } from '../../src/core/mapper-purity'

test('pure projection mappers have no free identifiers', () => {
  expect(freeIdentifiers('(s) => ({ question: s.ctx.question, briefs: s.gather })')).toEqual([])
  expect(freeIdentifiers('s => s.distill')).toEqual([])
  expect(freeIdentifiers('({ ctx }) => ({ q: ctx.question })')).toEqual([])
  expect(freeIdentifiers('(s) => s.items.map((e) => e.id)')).toEqual([])
  expect(freeIdentifiers('(s) => ({ n: Math.min(3, s.xs.length), raw: JSON.stringify(s.ctx) })')).toEqual([])
})

test('outer-closure references are caught', () => {
  expect(freeIdentifiers('(s) => ({ q: outerQuestion })')).toEqual(['outerQuestion'])
  expect(freeIdentifiers('(s) => helper(s.ctx)')).toEqual(['helper'])
  expect(freeIdentifiers('(s) => ({ topic })')).toEqual(['topic'])   // shorthand property
})

test('spread of an outer binding is caught; spread of a scope projection is not', () => {
  expect(freeIdentifiers('() => ({ ...leaked })')).toEqual(['leaked'])
  expect(freeIdentifiers('(s) => ({ ...s.ctx, extra: leaked })')).toEqual(['leaked'])
  expect(freeIdentifiers('(s) => ({ ...s.gather })')).toEqual([])
})

test('object keys, property accesses, strings, and ternaries are not flagged', () => {
  expect(freeIdentifiers('(s) => ({ label: "use config here", value: s.a ? s.b : s.c })')).toEqual([])
})

test('template-literal interpolations are scanned (leaks caught, bound refs pass)', () => {
  expect(freeIdentifiers('(s) => ({ q: `Compare ${tickerA} vs ${s.ctx.b}` })')).toEqual(['tickerA'])
  expect(freeIdentifiers('(s) => `${s.ctx.question} on ${s.ctx.date}`')).toEqual([])
})

test('regex literals are not scanned for identifiers', () => {
  expect(freeIdentifiers('(s) => s.x.replace(/a:/g, "")')).toEqual([])
  expect(freeIdentifiers('(s) => s.text.replace(/\\d+/g, " ")')).toEqual([])
  expect(freeIdentifiers('(s) => s.a / s.b / s.c')).toEqual([])
})

test('numeric exponent suffixes are not identifiers', () => {
  expect(freeIdentifiers('(s) => ({ n: s.x * 1e3 + 0.5e-2 })')).toEqual([])
})

test('assertPureMapper throws with the alias and the offending names', () => {
  expect(() => assertPureMapper('(s) => fn(s)', 'gather')).toThrow(/gather[\s\S]*\bfn\b/)
  expect(() => assertPureMapper('(s) => s.ctx', 'gather')).not.toThrow()
})
