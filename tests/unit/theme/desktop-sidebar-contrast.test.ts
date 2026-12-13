import { readFileSync } from 'node:fs'
import path from 'node:path'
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

// Allow no drift between the phone strip, desktop list and the contrast
// calculation. Measure the actual tint used over the solid navigation surface.
const css = readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
const tint =
  Number(
    css.match(
      /--workspace-current-bg:\s*color-mix\(\s*in srgb,\s*var\(--primary\) (\d+)%,\s*transparent\s*\)/u
    )?.[1]
  ) / 100

describe('workspace navigation legibility across every theme', () => {
  beforeEach(() => root().removeAttribute('style'))

  it('uses the tested surface for active desktop and phone entries', () => {
    expect(tint).toBeGreaterThan(0)
    for (const file of ['DesktopSidebar', 'MobileTabBar']) {
      const source = readFileSync(
        path.join(process.cwd(), 'app/components/navigation/' + file + '.tsx'),
        'utf8'
      )
      expect(source).toContain('bg-(--workspace-current-bg)')
    }
  })

  it.each(Object.entries(allThemes))('%s', (code, theme) => {
    applyThemeToCSS(theme)
    const style = root().style
    const surface = style.getPropertyValue('--dropdown-bg-solid').trim()
    const primary = style.getPropertyValue('--primary').trim()
    const text = style.getPropertyValue('--text-primary').trim()
    const currentRow = compositeOver(primary, surface, tint)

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
