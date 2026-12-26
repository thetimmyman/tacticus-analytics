import type { Palette } from './identity'
import { amount, duration } from './board'
import { bodyY, label, fill, white, muted, fade, type Paint } from './canvas'
import { portrait, type Art, type Picture } from './art'
import type { BossPage } from './pages'

export const rowHeight = (sides: number) => 257 + Math.ceil(sides / 2) * 76

export function bossesHeight(page: BossPage) {
  return (
    bodyY +
    page.stages.reduce(
      (height, s) => height + rowHeight(s.clears[page.index]!.sides.length),
      0
    ) +
    10
  )
}

export function background(
  c: Paint,
  y: number,
  image: Picture | undefined,
  accent: string,
  level: string,
  rowH: number,
  p: Palette
) {
  c.save()
  c.beginPath()
  c.rect(34, y, 1132, rowH - 15)
  c.clip()
  fill(c, fade(c, 34, 1166, p.wash, p.panel, p.stripe), 34, y, 1132, rowH)
  if (image) {
    const h = (317 * image.height) / image.width
    c.drawImage(image, 851, y - Math.max(0, h - rowH + 15) * 0.45, 317, h)
  } else {
    label(c, level, 1020, y + 125, 243, 126, accent, 'center')
  }
  fill(
    c,
    fade(c, 852, 1015, p.stripe, p.stripe + 'ad', p.stripe + '00'),
    851,
    y,
    165,
    rowH
  )
  fill(c, fade(c, 34, 440, accent + '40', accent + '00'), 34, y, 416, 65)
  fill(c, fade(c, 34, 1166, accent, p.rule, accent), 34, y, 1132, 3)
  fill(c, accent, 34, y, 5, rowH)
  fill(c, accent, 1159, y + rowH - 67, 7, 52)
  fill(c, accent, 1108, y + rowH - 20, 58, 5)
  c.restore()
}

export function bosses(c: Paint, page: BossPage, art: Art, p: Palette) {
  const { rule, trim: gold } = p
  const { raid, index, stages } = page
  const loop = raid.loops[index]!
  let y = bodyY + 9
  stages.forEach((s) => {
    const row = s.clears[index]!
    const rowH = rowHeight(row.sides.length)
    const accent = s.level.startsWith('M') ? p.trim : p.light
    background(c, y, art.get(s.level), accent, s.level, rowH, p)
    label(c, s.level, 60, y + 36, 58, 30, accent)
    label(c, s.name || 'Boss', 128, y + 36, 309, 34)
    label(
      c,
      row.main + ' boss  /  ' + row.side + ' side tokens',
      61,
      y + 93,
      369,
      26,
      gold
    )
    if (row.usage != null) {
      const line = 'Most used squad  ·  ' + row.usage + '%'
      label(c, line, 61, y + 135, 364, 22, muted)
      row.squad.forEach((hero, j) =>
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
        row.main ? 'Squad data unavailable' : 'No main boss hits',
        61,
        y + 166,
        361,
        24,
        muted,
        'left',
        500
      )
    }
    label(c, 'LOOP ' + loop.number, 669, y + 38, 120, 21, white, 'center')
    label(c, 'BENCHMARK', 810, y + 38, 139, 21, muted, 'center')
    fill(c, rule, 731, y + 25, 2, 197)
    if (row.sides.length) fill(c, rule, 61, y + 238, 812, 2)
    row.sides.forEach((side, j) => {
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
      const damage =
        side.median == null ? '' : '  ·  ' + amount(side.median) + ' median'
      label(
        c,
        side.tokens + (side.tokens === 1 ? ' token' : ' tokens') + damage,
        x + 74,
        mid + 15,
        310,
        21,
        muted
      )
    })
    const comparisons = [
      ['Set tokens', String(row.main + row.side), s.average?.toFixed(1) ?? '—'],
      [
        'Median hit',
        row.median == null ? '—' : amount(row.median),
        s.median == null ? '—' : amount(s.median)
      ],
      ['Clear time', duration(row.minutes), duration(s.minutes)]
    ]
    comparisons.forEach(([text, value, ref], j) => {
      const mid = y + 89 + j * 55
      fill(c, rule, 461, mid - 27, 412, 1.5)
      label(c, text!, 460, mid, 137, 23, muted)
      label(c, value!, 669, mid, 115, 28, white, 'center')
      label(c, ref!, 810, mid, 116, 26, muted, 'center')
    })
    y += rowH
  })
}
