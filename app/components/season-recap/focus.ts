import { amount, type Board } from './board'
import { bodyY, label, fill, muted } from './canvas'
import type { Paint } from './canvas'
import { portrait, type Art } from './art'
import { background } from './bosses'
import type { Palette } from './identity'

type Focus = NonNullable<Board['focus']>
export function focusHeight(focus?: Focus) {
  return focus ? 220 + Math.ceil(focus.sides.length / 2) * 76 : 0
}

export function focusPanel(c: Paint, focus: Focus, art: Art, p: Palette) {
  const y = bodyY + 9
  const height = focusHeight(focus)
  background(
    c,
    y,
    art.get('$boss'),
    p.light,
    focus.level.split(' ')[0]!,
    height,
    p
  )
  label(c, focus.title, 61, y + 36, 396, 36)
  if (focus.usage != null) {
    label(
      c,
      'Most used squad  ·  ' + focus.usage + '%',
      61,
      y + 92,
      392,
      24,
      muted
    )
    focus.squad.forEach((hero, i) =>
      portrait(
        c,
        art.get(hero),
        94 + i * 77,
        y + 149,
        32,
        p.light,
        hero.slice(-3)
      )
    )
  } else {
    label(c, 'Squad data unavailable', 61, y + 129, 385, 25, muted, 'left', 500)
  }
  fill(c, p.rule, 475, y + 26, 2, 153)
  label(c, 'MEDIAN HIT', 583, y + 74, 170, 22, muted, 'center')
  label(c, 'BEST HIT', 766, y + 74, 163, 22, muted, 'center')
  label(
    c,
    focus.median == null ? '—' : amount(focus.median),
    583,
    y + 128,
    170,
    38,
    p.light,
    'center'
  )
  label(
    c,
    focus.best == null ? '—' : amount(focus.best),
    766,
    y + 128,
    165,
    38,
    p.trim,
    'center'
  )
  if (focus.sides.length) fill(c, p.rule, 61, y + 201, 798, 2)
  focus.sides.forEach((side, i) => {
    const x = 61 + (i % 2) * 408
    const mid = y + 239 + Math.floor(i / 2) * 76
    portrait(c, art.get('$side' + i), x + 29, mid, 26, p.trim, 'S' + (i + 1))
    label(c, side.name, x + 74, mid - 13, 305, 25)
    label(
      c,
      side.tokens +
        (side.tokens === 1 ? ' side token' : ' side tokens') +
        ' · separate',
      x + 74,
      mid + 15,
      305,
      21,
      muted
    )
  })
}
