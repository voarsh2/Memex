import { DEFAULT_HIGHLIGHT_COLOR } from '../../../annotations/constants'
import type { HighlightColor } from './types'

export const HIGHLIGHT_COLORS_DEFAULT: HighlightColor[] = [
    { id: 'default', color: { ...DEFAULT_HIGHLIGHT_COLOR }, label: null },
    { id: 'one', color: { r: 112, g: 214, b: 255, a: 1 }, label: null },
    { id: 'two', color: { r: 255, g: 112, b: 166, a: 1 }, label: null },
    { id: 'three', color: { r: 255, g: 151, b: 112, a: 1 }, label: null },
    { id: 'four', color: { r: 255, g: 214, b: 112, a: 1 }, label: null },
    { id: 'five', color: { r: 233, g: 255, b: 112, a: 1 }, label: null },
]
