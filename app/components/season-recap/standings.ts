import { percent } from './board'
import {
  bodyY,
  fill,
  label,
  fade,
  white,
  muted,
  gold,
  ice,
  red,
  green,
  rule,
  ink,
  type Paint
} from './canvas'
import type { RecapPage } from './pages'

type Standings = Extract<RecapPage, { kind: 'standings' }>
const rowHeight = 52
const top = bodyY + 58

export function standingsHeight(page: Standings) {
  return top + rowHeight * page.board.rows.length + 12
}

function rank(c: Paint, n: number, y: number) {
  const medal = [gold, '#d5e0f3', '#edaa76'][n - 1]
  if (medal) {
    c.save()
    c.translate(63, y)
    c.rotate(Math.PI / 4)
    fill(c, medal, -15, -15, 30, 30)
    c.restore()
  }
  label(c, String(n), 63, y, 41, 23, medal ? ink : muted, 'center')
}

function comparison(c: Paint, value: number | null, y: number, scale: number) {
  const color = !value ? white : value > 0 ? green : red
  fill(c, '#263951', 952, y - 5, 92, 10)
  if (value)
    fill(
      c,
      color,
      998,
      y - 5,
      Math.sign(value) * Math.max(2, (46 * Math.abs(value)) / scale),
      10
    )
  fill(c, muted, 997, y - 10, 2, 20)
  label(
    c,
    percent(value),
    1160,
    y,
    102,
    25,
    value == null ? muted : color,
    'right'
  )
}

export function standings(c: Paint, { board: b, offset, total }: Standings) {
  const start = Math.min(468, 941 - 85 * b.columns.length)
  const stride = (941 - start) / b.columns.length
  const columnX = (i: number) => start + (i + 0.5) * stride
  const peak = Math.max(1, ...b.rows.map((r) => Math.abs(r.relative ?? 0)))
  const y = bodyY + 24
  label(c, '#', 63, y, 40, 21, muted, 'center')
  const range =
    total > b.rows.length
      ? '  ' + (offset + 1) + '–' + (offset + b.rows.length) + ' / ' + total
      : ''
  label(c, 'MEMBER' + range, 103, y, start - 110, 21, muted)
  b.columns.forEach((text, i) =>
    label(
      c,
      text.toUpperCase(),
      columnX(i),
      y,
      stride - 10,
      21,
      muted,
      'center'
    )
  )
  label(c, b.benchmark.toUpperCase(), 1160, y, 190, 21, ice, 'right')
  b.rows.forEach(({ name, values, relative }, i) => {
    const n = offset + i + 1
    const y = top + i * rowHeight
    fill(c, i % 2 ? '#0d1c32' : '#13243b', 28, y, 1144, rowHeight - 2)
    if (n <= 3)
      fill(
        c,
        fade(c, 28, start, n === 1 ? '#66522b' : '#30415b', '#11223a00'),
        28,
        y,
        start - 28,
        rowHeight - 2
      )
    const mid = y + rowHeight / 2
    rank(c, n, mid)
    label(c, name, 103, mid, start - 114, 27)
    values.forEach((v, j) =>
      label(
        c,
        v,
        columnX(j),
        mid,
        stride - 10,
        27,
        j === values.length - 1 ? gold : white,
        'center'
      )
    )
    comparison(c, relative, mid, peak)
  })
  fill(c, rule, 28, top - 3, 1144, 2)
}
