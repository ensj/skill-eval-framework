// tests/styles/assemble.test.ts
import { test, expect } from 'vitest'
import { assembleMethodResults } from '../../src/styles/assemble'

test('joins quality (from leaderboard) with cost (runCost) and tags direction', () => {
  const styles = [{ id: 'baseline', direction: 'prompt' }, { id: 'bullet', direction: 'output' }]
  const leaderboard = [
    { variant: 'baseline', mean: 0.8, stdev: 0.1, runs: 5 },
    { variant: 'bullet', mean: 0.75, stdev: 0.05, runs: 5 },
  ]
  const texts = {
    // promptCost('a'*40) = max(1, 10) = 10 ; outputCost(['x'*40]) = 10 -> runCost = 20
    baseline: { prompt: 'a'.repeat(40), artifacts: ['x'.repeat(40)] },
    // 10 + outputCost(['x'*8]=max(1,2)=2) = 12
    bullet: { prompt: 'a'.repeat(40), artifacts: ['x'.repeat(8)] },
  }
  const m = assembleMethodResults(styles, leaderboard, texts)
  expect(m[0]!.method).toBe('baseline')
  expect(m[0]!.cost_tokens).toBe(20)
  expect(m[0]!.tags.direction).toBe('prompt')
  expect(m[0]!.quality_mean).toBe(0.8)
  expect(m[1]!.cost_tokens).toBe(12)
  expect(m[1]!.quality_mean).toBe(0.75)
})

test('a style missing from the leaderboard gets zeroed quality, not dropped', () => {
  const m = assembleMethodResults(
    [{ id: 'ghost', direction: 'prompt' }],
    [],
    { ghost: { prompt: 'hi', artifacts: [] } },
  )
  expect(m).toHaveLength(1)
  expect(m[0]!.quality_mean).toBe(0)
  expect(m[0]!.runs).toBe(0)
})
