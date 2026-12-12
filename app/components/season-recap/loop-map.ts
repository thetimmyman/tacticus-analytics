import type { Palette } from './identity'
import {
  bodyY,
  label,
  fill,
  muted,
  white,
  green,
  red,
  type Paint
} from './canvas'
import { portrait, type Art } from './art'
import type { LoopPage } from './pages'

const left = 336
const avgX = 1102
const top = bodyY + 68
const rowH = 106

export function mapHeight(page: LoopPage) {
  return top + rowH * page.raid.stages.length + 156
}

function cells(
  c: Paint,
  page: LoopPage,
  x: number,
  w: number,
  i: number,
  base: number,
  p: Palette
) {
  const { rule, trim: gold } = p
  const { raid } = page
  const loop = raid.loops[i]!
  const mid = x + w / 2
  const last = base + 138
  label(
    c,
    'LOOP ' + loop.number,
    mid,
    top - 33,
    w - 8,
    22,
    loop.complete ? muted : gold,
    'center'
  )
  raid.stages.forEach((stage, j) => {
    const y = top + rowH * j
    const value = stage.tokens[i]
    fill(c, p.stripe, x + 3, y, w - 6, rowH - 5)
    if (loop.complete && value != null && stage.average != null) {
      const d = value - stage.average
      c.globalAlpha = Math.min(0.74, Math.abs(d) * 0.32)
      fill(c, d > 0 ? '#d34d51' : '#27ac80', x + 3, y, w - 6, rowH - 5)
      c.globalAlpha = 1
    }
    if (!loop.complete && value != null) {
      c.save()
      c.beginPath()
      c.rect(x + 3, y, w - 6, rowH - 5)
      c.clip()
      c.beginPath()
      for (let k = -rowH; k < w; k += 16) {
        c.moveTo(x + k, y + rowH)
        c.lineTo(x + k + rowH, y)
      }
      c.strokeStyle = p.trim + '40'
      c.lineWidth = 2
      c.stroke()
      c.restore()
    }
    label(
      c,
      value == null ? '—' : String(value),
      mid,
      y + rowH / 2 - 2,
      w - 12,
      33,
      value == null ? '#768ba7' : white,
      'center'
    )
  })
  if (!loop.complete) {
    c.strokeStyle = gold
    c.lineWidth = 3
    c.strokeRect(x + 1, bodyY + 8, w - 2, last - bodyY)
  }
  label(
    c,
    String(loop.tokens) + (loop.complete ? '' : '+'),
    mid,
    base + 38,
    w - 12,
    33,
    loop.complete ? white : gold,
    'center'
  )
  if (raid.average == null || !loop.complete) return
  const diff = loop.tokens - raid.average
  const color = diff === 0 ? muted : diff < 0 ? green : red
  const delta = (diff > 0 ? '+' : '') + Number(diff.toFixed(1))
  const limit = Math.max(
    1,
    ...raid.loops
      .filter((l) => l.complete)
      .map((l) => Math.abs(l.tokens - raid.average!))
  )
  fill(c, rule, x, base + 81, w, 2)
  if (diff)
    fill(c, color, x + w * 0.15, base + 82, w * 0.7, (-17 * diff) / limit)
  label(c, delta, mid, base + 117, w - 10, 23, color, 'center')
}

export function loopMap(c: Paint, page: LoopPage, art: Art, p: Palette) {
  const { rule, trim: gold, light: ice } = p
  const { raid, indices } = page
  const base = top + raid.stages.length * rowH
  const w = (1034 - left) / indices.length
  label(c, 'BOSS SET', 43, top - 33, 250, 22, muted)
  label(c, 'AVG', avgX, top - 33, 112, 22, gold, 'center')
  raid.stages.forEach((s, j) => {
    const y = top + j * rowH
    const mid = y + rowH / 2 - 2
    const color = s.level.startsWith('M') ? p.light : gold
    fill(c, p.panel, 30, y, left - 30, rowH - 5)
    fill(c, p.inset, 1042, y, 125, rowH - 5)
    portrait(c, art.get(s.level), 82, mid, 37, color, s.level)
    label(c, s.level, 136, mid - 18, 176, 22, color)
    label(c, s.name || 'Boss', 136, mid + 14, 185, 27)
    label(c, s.average?.toFixed(1) ?? '—', avgX, mid, 104, 32, gold, 'center')
  })
  fill(c, rule, 31, base + 3, 1136, 2)
  label(c, 'TOTAL TOKENS', 42, base + 38, 268, 26)
  label(c, 'vs average', 42, base + 81, 269, 23, muted)
  label(c, 'Fewer tokens is better', 42, base + 115, 266, 21, ice, 'left', 500)
  label(
    c,
    raid.average?.toFixed(1) ?? '—',
    avgX,
    base + 38,
    118,
    32,
    gold,
    'center'
  )
  indices.forEach((index, j) => cells(c, page, left + w * j, w, index, base, p))
}
