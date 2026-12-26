import { monogram, type GuildStyle, type Palette } from './identity'
import { drawCrest } from './crest'
import type { Art, Picture } from './art'
import type { Board } from './board'

export const width = 1200
export const bodyY = 280
export const headerH = 164
export const footerH = 130
export const ink = '#081222'
export const white = '#f3f8ff'
export const muted = '#b6c9e5'
export const gold = '#ffd574'
export const green = '#72e4ba'
export const red = '#ff9287'

export type Paint = CanvasRenderingContext2D
type Fill = string | CanvasGradient

export function fill(
  c: Paint,
  color: Fill,
  x: number,
  y: number,
  w: number,
  h: number
) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

export function fade(c: Paint, from: number, to: number, ...colors: string[]) {
  const gradient = c.createLinearGradient(from, 0, to, 0)
  colors.forEach((color, i) =>
    gradient.addColorStop(i / (colors.length - 1), color)
  )
  return gradient
}

export function label(
  c: Paint,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  size = 26,
  color = white,
  align: CanvasTextAlign = 'left',
  weight = 700
) {
  c.font =
    weight +
    ' ' +
    size +
    'px "Roboto Condensed", "Arial Narrow", Arial, sans-serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(text, x, y + 1, maxWidth)
}

export function textWidth(
  c: Paint,
  text: string,
  size: number,
  weight: number
) {
  label(c, '', 0, 0, 1, size, white, 'left', weight)
  return c.measureText(text).width
}

/** Cuts a name with an ellipsis instead of squeezing it. */
function clipped(
  c: Paint,
  text: string,
  room: number,
  size: number,
  weight: number
) {
  const letters = Array.from(text)
  let shown = text
  while (letters.length && textWidth(c, shown, size, weight) > room) {
    letters.pop()
    shown = letters.join('').trimEnd() + '…'
  }
  return shown
}

/** Shrinks a long name to the smallest size, then cuts it. */
export function fitted(
  c: Paint,
  text: string,
  x: number,
  y: number,
  room: number,
  largest: number,
  smallest: number,
  weight = 700
) {
  const wide = Math.max(1, textWidth(c, text, largest, weight))
  const size = Math.max(
    smallest,
    Math.min(largest, Math.floor((largest * room) / wide))
  )
  const shown = clipped(c, text, room, size, weight)
  label(c, shown, x, y, room, size, white, 'left', weight)
}

function shape(c: Paint, color: Fill, ...points: number[]) {
  c.beginPath()
  c.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2)
    c.lineTo(points[i]!, points[i + 1]!)
  c.closePath()
  c.fillStyle = color
  c.fill()
}

export function insignia(
  c: Paint,
  guild: string,
  p: Palette,
  crest: Picture | undefined,
  style: GuildStyle
) {
  c.save()
  c.translate(107, 84)
  if (crest && style.crestLayout !== 'shield') {
    drawCrest(c, crest, 160, 134)
    c.restore()
    return
  }
  const metal = fade(c, -81, 81, p.trim, white, p.trim, p.light, white)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    for (let i = 0; i < 3; i++) {
      const y = i * 15 - 22
      shape(c, metal, 53, y, 79 - i * 5, y - 11, 74 - i * 5, y + 1, 53, y + 11)
    }
    c.restore()
  }
  shape(c, metal, -56, -60, 56, -60, 56, 39, 0, 69, -56, 39)
  shape(c, p.base, -53, -57, 53, -57, 53, 37, 0, 65, -53, 37)
  shape(
    c,
    fade(c, -51, 51, p.wash, p.stripe, p.wash),
    -50,
    -54,
    50,
    -54,
    50,
    34,
    0,
    61,
    -50,
    34
  )
  if (crest) {
    c.translate(0, -7)
    drawCrest(c, crest, 98, 94)
  } else {
    shape(c, p.primary + '55', -49, -53, 0, -53, 0, 60, -49, 34)
    label(
      c,
      style.emblem || monogram(guild),
      0,
      -7,
      86,
      52,
      white,
      'center',
      800
    )
    shape(c, p.trim, 0, 31, 6, 38, 0, 45, -6, 38)
  }
  c.restore()
}

export function backdrop(c: Paint, h: number, p: Palette, banner?: Picture) {
  fill(c, p.base, 0, 0, width, h)
  fill(c, fade(c, 0, width, p.wash, p.panel, p.wash), 0, 0, width, 164)
  if (banner) {
    const fit = Math.max(width / banner.width, 164 / banner.height)
    const w = banner.width * fit,
      bh = banner.height * fit
    c.save()
    c.beginPath()
    c.rect(0, 0, width, 164)
    c.clip()
    c.drawImage(banner, (width - w) / 2, (164 - bh) / 2, w, bh)
    fill(
      c,
      fade(
        c,
        0,
        width,
        p.base + 'a8',
        p.base + 'eb',
        p.base + 'a6',
        p.base + '6c',
        p.base + 'd9'
      ),
      0,
      0,
      width,
      164
    )
    c.restore()
  } else {
    const glow = c.createRadialGradient(735, 0, 0, 735, 0, 434)
    glow.addColorStop(0, p.primary + '59')
    glow.addColorStop(1, p.primary + '00')
    fill(c, glow, 0, 0, width, 164)
    for (let i = 1; i < 290; i++) {
      const x = (i * 997) % width,
        y = (i * i * 19) % 163,
        r = i % 17 === 0 ? 2.6 : 1.3
      fill(c, '#f1faff48', x, y, r, r)
    }
  }
  shape(c, p.base + 'a0', 838, 78, 1188, 78, 1188, 140, 811, 140)
  shape(c, p.trim, 828, 78, 834, 78, 806, 140, 800, 140)
  for (let i = 0; i < 3; i++) {
    const x = width - 46 - i * 20
    shape(
      c,
      i === 0 ? p.trim : p.light + '94',
      x,
      13,
      x + 12,
      13,
      x - 4,
      44,
      x - 16,
      44
    )
  }
  c.strokeStyle = p.rule
  c.lineWidth = 2
  c.strokeRect(12, 12, width - 24, h - 24)
  for (const x of [12, width - 12])
    for (const y of [12, h - 12]) {
      fill(c, p.trim, x - 2, y - 2, x === 12 ? 68 : -68, 4)
      fill(c, p.trim, x - 2, y - 2, 4, y === 12 ? 34 : -34)
    }
}

export function frame(
  c: Paint,
  h: number,
  b: Board,
  brand: string,
  p: Palette,
  art: Art,
  style: GuildStyle
) {
  const { trim, light, rule } = p
  backdrop(c, h, p, art.get('$banner'))
  insignia(c, b.guild, p, art.get('$crest') ?? art.get('$fallback'), style)
  c.save()
  c.shadowColor = '#000000aa'
  c.shadowBlur = 5
  label(
    c,
    (b.mode + '   /   ' + b.period).toUpperCase(),
    205,
    56,
    862,
    24,
    light
  )
  fitted(c, b.guild, 203, 108, 580, 49, 36)
  label(
    c,
    b.focus ? 'SINGLE BOSS' : b.title.toUpperCase(),
    1153,
    109,
    308,
    31,
    trim,
    'right'
  )
  c.restore()
  fill(c, fade(c, 12, 1188, light, p.primary, trim), 12, 164, 1176, 4)
  fill(
    c,
    fade(c, 12, 1188, p.wash, p.panel, p.stripe, p.panel),
    14,
    168,
    1172,
    102
  )
  b.stats.forEach(({ label: text, value }, i) => {
    const x = 16 + i * 292
    if (i) fill(c, rule, x, 184, 2, 68)
    label(c, text.toUpperCase(), x + 146, 196, 256, 21, muted, 'center')
    label(c, value, x + 146, 239, 251, 39, i === 0 ? trim : white, 'center')
  })
  fill(c, rule, 14, 270, width - 28, 2)
  fill(c, rule, 40, h - footerH + 6, 1120, 2)
  const words = b.note.split(' ')
  let middle = 0
  while (
    middle < words.length &&
    words.slice(0, middle).join(' ').length < b.note.length / 2
  )
    middle++
  const end = words.findIndex((w) => w.endsWith('.')) + 1
  if (
    end &&
    end < words.length &&
    words.slice(0, end).join(' ').length > b.note.length * 0.3 &&
    words.slice(end).join(' ').length > b.note.length * 0.3
  )
    middle = end
  label(
    c,
    words.slice(0, middle).join(' '),
    45,
    h - 92,
    1110,
    22,
    muted,
    'left',
    500
  )
  label(
    c,
    words.slice(middle).join(' '),
    45,
    h - 64,
    1110,
    22,
    muted,
    'left',
    500
  )
  label(c, brand, 1150, h - 36, 500, 21, light, 'right')
  fill(c, fade(c, 42, 700, trim, p.base), 42, h - 37, 658, 2)
}
