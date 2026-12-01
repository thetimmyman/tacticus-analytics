import { beforeEach, describe, expect, it } from 'vitest'
import { allThemes, applyThemeToCSS } from '@/app/lib/theme-system'
import { getContrastRatio } from '@/app/lib/utils/contrast'

const AA_NORMAL_TEXT = 4.5
const root = () => document.documentElement

function parseColor(value: string): [number, number, number, number] {
  const trimmed = value.trim()
  const hex = /^#([0-9a-f]{6})$/iu.exec(trimmed)
  if (hex) {
    const n = parseInt(hex[1]!, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]
  }
  const rgb = /^rgba?\(([^)]+)\)$/iu.exec(trimmed)
  if (!rgb) throw new Error(`Unparseable color: ${value}`)
  const [r = 0, g = 0, b = 0, a = 1] = rgb[1]!.split(',').map(Number)
  return [r, g, b, a]
}

function compositeOver(top: string, below: string, alpha?: number): string {
  const [r, g, b, a] = parseColor(top)
  const [br, bg, bb] = parseColor(below)
  const opacity = alpha ?? a
  const channel = (fg: number, back: number) =>
    Math.round(fg * opacity + back * (1 - opacity))
      .toString(16)
      .padStart(2, '0')
  return `#${channel(r, br)}${channel(g, bg)}${channel(b, bb)}`
}

// The sidebar paints every label, icon, focus ring and current-row edge bar in
// --text-primary over --dropdown-bg-solid, and marks the current row with a 14%
// tint of --primary behind its label. (--text-secondary and --primary alone do
// not clear contrast on every theme surface, so the sidebar does not use them
// for anything that must be read or seen.)
describe('desktop sidebar legibility across every theme', () => {
  beforeEach(() => root().removeAttribute('style'))

  it.each(Object.entries(allThemes))('%s', (code, theme) => {
    applyThemeToCSS(theme)
    const style = root().style
    const surface = style.getPropertyValue('--dropdown-bg-solid').trim()
    const primary = style.getPropertyValue('--primary').trim()
    const text = style.getPropertyValue('--text-primary').trim()
    const currentRow = compositeOver(primary, surface, 0.08)

    expect(
      getContrastRatio(text, surface),
      `${code} labels, focus ring and edge bar`
    ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
    expect(
      getContrastRatio(text, currentRow),
      `${code} current row label`
    ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
  })
})
