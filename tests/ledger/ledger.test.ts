import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ledgerRowSchema } from '../../src/core/strategy-records'

// Self-defense for the committed ledger: every appended line must remain consumable.
// A line is valid iff it is JSON and is either a sweep row (ledgerRowSchema) or carries a
// recognized `kind`. Extend RECOGNIZED_KINDS deliberately when a new row kind is introduced.
const RECOGNIZED_KINDS = ['composition-frontier', 'composition-frontier-deterministic'] as const

const ledgerPath = join(__dirname, '../../ledger/sweeps.jsonl')
const lines = readFileSync(ledgerPath, 'utf8').split('\n').filter((l) => l.trim().length > 0)

test('committed ledger is non-empty', () => {
  expect(lines.length).toBeGreaterThan(0)
})

test('every committed ledger line is valid JSON', () => {
  for (const [i, line] of lines.entries()) {
    expect(() => JSON.parse(line), `line ${i + 1} is not valid JSON`).not.toThrow()
  }
})

test('every committed ledger line is a sweep row or carries a recognized kind', () => {
  for (const [i, line] of lines.entries()) {
    const raw = JSON.parse(line) as Record<string, unknown>
    const asSweep = ledgerRowSchema.safeParse(raw)
    if (asSweep.success) continue
    expect(
      typeof raw.kind === 'string' && (RECOGNIZED_KINDS as readonly string[]).includes(raw.kind),
      `line ${i + 1} is neither a valid sweep row nor a recognized kind (kind=${JSON.stringify(raw.kind)})`,
    ).toBe(true)
  }
})

test('committed ledger contains at least one valid sweep row', () => {
  expect(lines.some((l) => ledgerRowSchema.safeParse(JSON.parse(l)).success)).toBe(true)
})
