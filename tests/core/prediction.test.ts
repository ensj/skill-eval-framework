import { test, expect } from 'vitest'
import { predict, type Stat } from '../../src/core/prediction'

const a: Stat = { mu: 0.9, sigma: 0.05 }
const b: Stat = { mu: 0.8, sigma: 0.10 }

test('seq: mu = product, sigma = max', () => {
  const r = predict({ op: 'seq' }, [a, b])
  expect(r.mu).toBeCloseTo(0.72, 5)
  expect(r.sigma).toBeCloseTo(0.10, 5)
})

test('fanout: mu unchanged, sigma = sigma/sqrt(N)', () => {
  const r = predict({ op: 'fanout', n: 4 }, [a])
  expect(r.mu).toBeCloseTo(0.9, 5)
  expect(r.sigma).toBeCloseTo(0.025, 5)
})

test('fanin: mu = reducer mu (input-conditioning deferred to residual evidence), sigma = reducer sigma', () => {
  const r = predict({ op: 'fanin' }, [a, b]) // last stat is the reducer
  expect(r.mu).toBeCloseTo(0.8, 5)
  expect(r.sigma).toBeCloseTo(0.10, 5)
})

test('delegate: branch-probability-weighted mu, scaled by classifier accuracy', () => {
  const r = predict({ op: 'delegate', p: [0.5, 0.5], accuracy: 0.9 }, [a, b])
  // (0.5*0.9 + 0.5*0.8) * 0.9 = 0.765
  expect(r.mu).toBeCloseTo(0.765, 5)
})
