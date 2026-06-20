// src/styles/index.ts
import type { Style } from '../core/style'
import { baseline } from './baseline'
import { caveman } from './caveman'
import { terse } from './terse'
import { formal } from './formal'
import { bullet } from './bullet'

export const STYLES: Style[] = [baseline, caveman, terse, formal, bullet]
export const STYLE_BY_ID: Record<string, Style> =
  Object.fromEntries(STYLES.map((s) => [s.id, s]))
