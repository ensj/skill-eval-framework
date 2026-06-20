import { test, expect } from 'vitest'
import { tierVerdict, selectTier } from '../../src/sweep/tier-ladder'

test('tierVerdict: tie -> certify', () => {
  expect(tierVerdict('tie', 'opus', 'haiku', 'opus')).toBe('certify')
})
test('tierVerdict: cheaper tier wins -> certify (tier >= top)', () => {
  expect(tierVerdict('winner', 'haiku', 'haiku', 'opus')).toBe('certify')
})
test('tierVerdict: top wins -> eliminate', () => {
  expect(tierVerdict('winner', 'opus', 'haiku', 'opus')).toBe('eliminate')
})
test('tierVerdict: underpowered/continue -> undecided', () => {
  expect(tierVerdict('underpowered', 'opus', 'haiku', 'opus')).toBe('undecided')
  expect(tierVerdict('continue', 'opus', 'haiku', 'opus')).toBe('undecided')
})

test('selectTier: opus saturated -> uncertified_saturated @ top', () => {
  expect(selectTier(['haiku', 'sonnet'], true, {}, 'opus'))
    .toEqual({ status: 'uncertified_saturated', certifiedTier: 'opus' })
})
test('selectTier: haiku certifies -> certified haiku', () => {
  expect(selectTier(['haiku', 'sonnet'], false, { haiku: 'certify', sonnet: 'eliminate' }, 'opus'))
    .toEqual({ status: 'certified', certifiedTier: 'haiku' })
})
test('selectTier: haiku eliminated, sonnet certifies -> certified sonnet', () => {
  expect(selectTier(['haiku', 'sonnet'], false, { haiku: 'eliminate', sonnet: 'certify' }, 'opus'))
    .toEqual({ status: 'certified', certifiedTier: 'sonnet' })
})
test('selectTier: all eliminated -> top_only', () => {
  expect(selectTier(['haiku', 'sonnet'], false, { haiku: 'eliminate', sonnet: 'eliminate' }, 'opus'))
    .toEqual({ status: 'top_only', certifiedTier: 'opus' })
})
test('selectTier: cheapest undecided -> continue (cannot skip it)', () => {
  expect(selectTier(['haiku', 'sonnet'], false, { haiku: 'undecided', sonnet: 'certify' }, 'opus'))
    .toEqual({ status: 'continue', certifiedTier: null })
})
test('selectTier: haiku eliminated, sonnet undecided -> continue', () => {
  expect(selectTier(['haiku', 'sonnet'], false, { haiku: 'eliminate', sonnet: 'undecided' }, 'opus'))
    .toEqual({ status: 'continue', certifiedTier: null })
})
