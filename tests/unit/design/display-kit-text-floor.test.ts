/**
 * The compact display kit may not set text below the `micro` size (10.5px),
 * on phones included. This reads the kit's own sources and its stylesheet block
 * and fails on any smaller size. Rendered sizes still need a browser check.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import tailwindConfig from '@/tailwind.config'

const FLOOR_PX = 10.5
const ROOT_FONT_PX = 16

// DataTable's dense header (9px/10px, pinned by AvailabilityTable.test.tsx) predates
// the floor and is deliberately not covered yet.
const KIT_FILES = [
  'packages/ui-kit/src/Panel.tsx',
  'packages/ui-kit/src/Stat.tsx',
  'packages/ui-kit/src/Chip.tsx',
  'packages/ui-kit/src/SegmentedToggle.tsx',
  'packages/ui-kit/src/PageHeader.tsx',
  'packages/ui-kit/src/CopyableId.tsx',
  'app/components/ui/MetricBar.tsx',
  'app/components/ui/BarMeter.tsx'
]

function toPx(amount: string, unit: string): number {
  return unit === 'rem' || unit === 'em'
    ? Number.parseFloat(amount) * ROOT_FONT_PX
    : Number.parseFloat(amount)
}

/** Size utilities written as `text-[9px]` or `text-[length:0.6rem]`. */
function arbitrarySizes(source: string): Array<{ text: string; px: number }> {
  return [
    ...source.matchAll(/text-\[(?:length:)?(\d*\.?\d+)(px|rem|em)\]/gu)
  ].map((match) => ({
    text: match[0],
    px: toPx(match[1] ?? '0', match[2] ?? 'px')
  }))
}

/** `font-size` declarations inside the kit's block of globals.css. */
function kitStylesheetSizes(): Array<{ text: string; px: number }> {
  const css = readFileSync('app/globals.css', 'utf8')
  const start = css.indexOf('/* Compact display kit')
  const end = css.indexOf('@utility card-compact')
  expect(start).toBeGreaterThan(-1)
  expect(end).toBeGreaterThan(start)
  return [
    ...css.slice(start, end).matchAll(/font-size:\s*(\d*\.?\d+)(px|rem|em)/gu)
  ].map((match) => ({
    text: match[0],
    px: toPx(match[1] ?? '0', match[2] ?? 'px')
  }))
}

describe('display kit text floor', () => {
  it('defines micro as the 10.5px floor', () => {
    const micro = (
      tailwindConfig.theme?.extend as {
        fontSize?: Record<string, [string, unknown]>
      }
    ).fontSize?.micro?.[0]
    expect(micro).toBeDefined()
    expect(toPx(micro ?? '0', micro?.endsWith('rem') ? 'rem' : 'px')).toBe(
      FLOOR_PX
    )
  })

  it.each(KIT_FILES)('%s sets no text below the floor', (file) => {
    const source = readFileSync(file, 'utf8')
    const small = arbitrarySizes(source).filter(({ px }) => px < FLOOR_PX)
    expect(small).toEqual([])
    // text-2xs (10px) and every smaller named size sit below micro.
    expect(source).not.toMatch(/(?<![\w-])(?:[a-z0-9:]+:)?text-2xs(?![\w-])/u)
  })

  it('keeps the kit stylesheet block at or above the floor', () => {
    expect(kitStylesheetSizes().filter(({ px }) => px < FLOOR_PX)).toEqual([])
  })

  it('catches a size below the floor', () => {
    expect(
      arbitrarySizes('class="text-[9px] text-[10px] text-[0.6rem]"')
        .filter(({ px }) => px < FLOOR_PX)
        .map(({ text }) => text)
    ).toEqual(['text-[9px]', 'text-[10px]', 'text-[0.6rem]'])
  })
})
