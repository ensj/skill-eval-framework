import { test, expect } from 'vitest'
import { topLevelDeclNames, assertNoDeclCollisions } from '../../src/build/build'

// Duplicate `function` declarations in one function scope are LEGAL JS (last-one-wins), so the
// wrap-and-node--check test can't catch a name collision between two inlined cores. The build's
// own guard must.

test('topLevelDeclNames collects line-anchored function/const/let/var names', () => {
  const code = [
    'function alpha(x) { return x }',
    'async function beta() {}',
    'const gamma = 1',
    'let delta = 2',
    'var epsilon = 3',
    '  function nestedIndented() {}', // not line-anchored → not top-level in flat transpiled output
    'const obj = { fn: function inner() {} }', // `obj` counts, `inner` does not
  ].join('\n')
  expect(topLevelDeclNames(code)).toEqual(['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'obj'])
})

test('assertNoDeclCollisions passes when cores declare disjoint names', () => {
  expect(() =>
    assertNoDeclCollisions('patterns/x.js', [
      ['a.ts', 'function foo() {}\nconst bar = 1'],
      ['b.ts', 'function baz() {}'],
    ]),
  ).not.toThrow()
})

test('assertNoDeclCollisions throws on a duplicate function declaration across cores', () => {
  expect(() =>
    assertNoDeclCollisions('patterns/x.js', [
      ['a.ts', 'function mean(xs) { return 0 }'],
      ['b.ts', 'function mean(xs) { return 1 }'],
    ]),
  ).toThrow(/duplicate top-level declaration 'mean' in b\.ts \(already declared in a\.ts\)/)
})

test('assertNoDeclCollisions throws on a function/const cross-kind collision', () => {
  expect(() =>
    assertNoDeclCollisions('patterns/x.js', [
      ['a.ts', 'const limit = 5'],
      ['b.ts', 'function limit() {}'],
    ]),
  ).toThrow(/duplicate top-level declaration 'limit'/)
})
