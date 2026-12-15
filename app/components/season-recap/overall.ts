import { amount } from './board'
import { bodyY, fill, label, muted, white, type Paint } from './canvas'
import { portrait, type Art } from './art'
import { background, rowHeight } from './bosses'
import type { Palette } from './identity'
import type { OverallPage } from './pages'

// Same row shape as a loop's boss page: boss art, the most used squad and
// the side bosses fought, with season totals in place of loop benchmarks.
export function overallHeight(page: OverallPage) {
  return (
    bodyY +
    page.sets.reduce((height, s) => height + rowHeight(s.sides.length), 0) +
    10
  )
}

export function overall(c: Paint, page: OverallPage, art: Art, p: Palette) {
  const { rule, trim: gold } = p
  let y = bodyY + 9
  page.sets.forEach((s) => {
    const rowH = rowHeight(s.sides.length)
    const accent = s.level.startsWith('M') ? p.trim : p.light
    background(c, y, art.get(s.level), accent, s.level, rowH, p)
    label(c, s.level, 60, y + 36, 58, 30, accent)
    label(
      c,
      s.main ? s.name || 'Boss' : 'Side fights only',
      128,
      y + 36,
      309,
      34
    )
    label(
      c,
      s.main + ' boss  /  ' + s.side + ' side tokens',
      61,
      y + 93,
      369,
      26,
      gold
    )
    if (s.usage != null) {
      label(
        c,
        'Most used squad  ·  ' + s.usage + '%',
        61,
        y + 135,
        364,
        22,
        muted
      )
      s.squad.forEach((hero, j) =>
        portrait(
          c,
          art.get(hero),
          94 + j * 74,
          y + 191,
          31,
          accent,
          hero.slice(-3)
        )
      )
    } else {
      label(
        c,
        s.main ? 'Squad data unavailable' : 'No main boss hits',
        61,
        y + 166,
        361,
        24,
        muted,
        'left',
        500
      )
    }
    label(c, 'SEASON', 745, y + 38, 190, 21, white, 'center')
    if (s.sides.length) fill(c, rule, 61, y + 238, 812, 2)
    s.sides.forEach((side, j) => {
      const x = 61 + (j % 2) * 408
      const mid = y + 277 + Math.floor(j / 2) * 76
      portrait(
        c,
        art.get(s.level + ':' + j),
        x + 29,
        mid,
        26,
        gold,
        'S' + (j + 1)
      )
      label(c, side.name, x + 74, mid - 13, 310, 25)
      const median =
        side.median == null ? '' : '  ·  ' + amount(side.median) + ' median'
      label(
        c,
        side.tokens + (side.tokens === 1 ? ' token' : ' tokens') + median,
        x + 74,
        mid + 15,
        310,
        21,
        muted
      )
    })
    const totals = [
      ['Set tokens', amount(s.main + s.side)],
      ['Median hit', s.median == null ? '—' : amount(s.median)],
      ['Best hit', s.best == null ? '—' : amount(s.best)],
      ['Set damage', amount(s.damage)]
    ]
    totals.forEach(([text, value], j) => {
      const mid = y + 82 + j * 46
      fill(c, rule, 461, mid - 23, 412, 1.5)
      label(c, text!, 460, mid, 160, 23, muted)
      label(c, value!, 745, mid, 190, j ? 27 : 30, j ? white : gold, 'center')
    })
    y += rowH
  })
}
