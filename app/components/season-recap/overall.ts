import { amount } from './board'
import { bodyY, fade, fill, label, muted, white, type Paint } from './canvas'
import { portrait, type Art } from './art'
import type { Palette } from './identity'
import type { OverallPage } from './pages'

const top = bodyY + 68
const rowHeight = (count: number) => (count <= 7 ? 136 : 106)
export function overallHeight(page: OverallPage) {
  return top + page.sets.length * rowHeight(page.sets.length) + 9
}

export function overall(c: Paint, page: OverallPage, art: Art, p: Palette) {
  const h = rowHeight(page.sets.length)
  const peak = Math.max(1, ...page.sets.map((s) => s.main + s.side))
  const xs = [523, 609, 701, 833, 958, 1102]
  const widths = [78, 78, 91, 111, 111, 122]
  label(c, 'BOSS SET', 46, top - 34, 377, 22, muted)
  ;['Boss', 'Side', 'Tokens', 'Median', 'Best hit', 'Damage'].forEach(
    (name, i) => {
      label(
        c,
        name.toUpperCase(),
        xs[i]!,
        top - 34,
        widths[i]!,
        21,
        i === 2 ? p.trim : muted,
        'center'
      )
    }
  )
  page.sets.forEach((s, i) => {
    const y = top + h * i
    const mid = y + (h - 7) / 2
    const color = s.level.startsWith('M') ? p.trim : p.light
    const r = Math.min(51, (h - 25) / 2)
    const x = 45 + 2 * r + 24
    fill(
      c,
      fade(c, 30, 1170, p.wash, p.panel, p.stripe, p.panel),
      30,
      y,
      1140,
      h - 7
    )
    fill(c, color, 30, y, 4, h - 7)
    portrait(c, art.get(s.level), 49 + r, mid, r, color, s.level)
    const line = mid - (s.sides.length ? 15 : 0)
    label(c, s.level, x, line, 52, 27, color)
    label(c, s.main ? s.name : 'Side fights only', x + 61, line, 406 - x, 29)
    if (s.sides.length)
      label(
        c,
        s.sides.join('  ·  '),
        x,
        mid + 18,
        467 - x,
        21,
        muted,
        'left',
        500
      )
    const values = [s.main, s.side, s.main + s.side, s.median, s.best, s.damage]
    values.forEach((value, j) => {
      label(
        c,
        value == null ? '—' : amount(value),
        xs[j]!,
        mid - (j < 3 ? 9 : 0),
        widths[j]!,
        j === 2 ? 33 : 28,
        j === 2 ? p.trim : j === 0 ? p.light : white,
        'center'
      )
    })
    const w = 240 / peak
    fill(c, p.rule, 491, mid + 19, 240, 7)
    fill(c, p.light, 491, mid + 19, w * s.main, 7)
    fill(c, p.trim, 491 + w * s.main, mid + 19, w * s.side, 7)
    fill(c, p.rule, 761, mid - 27, 1.5, 54)
  })
}
