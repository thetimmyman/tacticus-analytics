import type { Board } from './board'

export const width = 1200
export const bodyY = 258
export const footerH = 130
export const ink = '#081222'
export const white = '#f3f8ff'
export const muted = '#b6c9e5'
export const gold = '#ffd574'
export const ice = '#62e7fa'
export const green = '#72e4ba'
export const red = '#ff9287'
export const rule = '#38516c'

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

function shape(c: Paint, color: Fill, ...points: number[]) {
  c.beginPath()
  c.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2)
    c.lineTo(points[i]!, points[i + 1]!)
  c.closePath()
  c.fillStyle = color
  c.fill()
}

// A small heraldic device that stays crisp at any export resolution.
function insignia(c: Paint, accent: string) {
  c.save()
  c.translate(111, 88)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    for (let i = 0; i < 3; i++) {
      const y = i * 14 - 22
      shape(
        c,
        fade(c, 26, 76, '#ae702b', gold, '#fff2ba'),
        18,
        y,
        74 - i * 10,
        y - 8,
        63 - i * 10,
        y + 5,
        21,
        y + 11
      )
    }
    c.restore()
  }
  shape(c, gold, 0, -39, 33, -25, 28, 14, 0, 42, -28, 14, -33, -25)
  shape(c, ink, 0, -34, 28, -22, 23, 12, 0, 35, -23, 12, -28, -22)
  shape(c, accent, 0, -26, 6, -6, 22, -2, 6, 4, 0, 26, -6, 4, -22, -2, -6, -6)
  shape(c, white, 0, -12, 3, -2, 0, 10, -3, -2)
  c.restore()
}

function backdrop(c: Paint, h: number, accent: string) {
  fill(c, ink, 0, 0, width, h)
  fill(c, fade(c, 0, width, '#13314c', '#101831', '#112943'), 0, 0, width, 142)
  const light = c.createRadialGradient(770, -140, 0, 770, -140, 420)
  light.addColorStop(0, accent + '64')
  light.addColorStop(1, accent + '00')
  fill(c, light, 0, 0, width, 142)
  // Stable positions mean the preview never jumps when the viewer changes tabs.
  for (let i = 1; i < 350; i++) {
    const x = (i * 997) % width
    const y = (i * i * 29) % 143
    const r = i % 13 === 0 ? 2.5 : 1.2
    fill(c, '#cff4ff59', x, y, r, r)
  }
  for (let i = 0; i < 3; i++) {
    const x = width - 64 - i * 21
    shape(c, accent + '55', x, 12, x + 13, 12, x - 10, 43, x - 23, 43)
  }
  c.strokeStyle = rule
  c.lineWidth = 2
  c.strokeRect(12, 12, width - 24, h - 24)
  for (const x of [12, width - 12])
    for (const y of [12, h - 12]) {
      fill(c, gold, x - 2, y - 2, x === 12 ? 68 : -68, 4)
      fill(c, gold, x - 2, y - 2, 4, y === 12 ? 34 : -34)
    }
}

export function frame(c: Paint, h: number, b: Board, brand: string) {
  const accent = b.mode === 'Guild War' ? '#ffad78' : ice
  backdrop(c, h, accent)
  insignia(c, accent)
  label(
    c,
    (b.mode + '   /   ' + b.period).toUpperCase(),
    206,
    57,
    660,
    23,
    accent
  )
  label(c, b.guild, 204, 104, 603, 49)
  label(c, b.title.toUpperCase(), 1152, 103, 330, 31, gold, 'right')
  fill(c, fade(c, 12, 1188, accent, '#375172', gold), 12, 142, 1176, 3)
  fill(
    c,
    fade(c, 12, 1188, '#13263f', '#0d1b31', '#142944'),
    14,
    145,
    1172,
    103
  )
  b.stats.forEach(({ label: text, value }, i) => {
    const x = 16 + i * 292
    if (i) fill(c, rule, x, 162, 2, 68)
    label(c, text.toUpperCase(), x + 146, 174, 256, 21, muted, 'center')
    label(c, value, x + 146, 217, 251, 39, i === 0 ? gold : white, 'center')
  })
  fill(c, rule, 14, 248, width - 28, 2)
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
  label(c, brand, 1150, h - 36, 500, 21, accent, 'right')
  fill(c, fade(c, 42, 700, gold, ink), 42, h - 37, 658, 2)
}
