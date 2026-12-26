import {
  backdrop,
  fade,
  fill,
  fitted,
  gold,
  headerH,
  ink,
  insignia,
  label,
  muted,
  textWidth,
  width,
  type Paint
} from './canvas'
import type { Art } from './art'
import { palette, type GuildStyle, type Palette } from './identity'

export interface AwardsPage {
  kind: 'awards'
  guild: string
  season: number
  title: string
  /** Highest first, at most three. */
  podium: { name: string; points: string }[]
  /** Boss shown beside the winner. */
  boss?: string
  /** The winner's own colours and crest, shown there when a guild has won. */
  emblem?: GuildStyle
  /** Why that boss is there, so it is not taken for the winner's portrait. */
  caption?: string
}

// Discord shows this about 400 pixels wide.
const smallest = 42
const medals = [gold, '#d5e0f3', '#edaa76']
const edge = 28
const top = headerH + 16
const winnerH = 330
const placeH = 150
const gap = 12
const artW = 380
const captionW = 520
const twoLine = 72
const oneLine = 56

export function awardsHeight({ podium }: AwardsPage) {
  return top + winnerH + (podium.length > 1 ? gap + placeH : 0) + edge
}

/** Two lines as even as the words allow; only their ends are ever cut. */
function wrapped(c: Paint, name: string, size: number) {
  const words = name.split(' ')
  const longest = (lines: string[]) =>
    Math.max(...lines.map((line) => textWidth(c, line, size, 800)))
  return words
    .slice(1)
    .map((_, i) => [
      words.slice(0, i + 1).join(' '),
      words.slice(i + 1).join(' ')
    ])
    .reduce(
      (best, lines) => (longest(lines) < longest(best) ? lines : best),
      [name]
    )
}

function medal(c: Paint, place: number, x: number, y: number) {
  c.save()
  c.translate(x, y)
  c.rotate(Math.PI / 4)
  fill(c, medals[place]!, -25, -25, 50, 50)
  c.restore()
  label(c, String(place + 1), x, y, 50, 42, ink, 'center', 800)
}

function winner(c: Paint, page: AwardsPage, art: Art, p: Palette) {
  const { name, points } = page.podium[0]!
  const full = width - 2 * edge
  const image = art.get('$boss')
  c.save()
  c.beginPath()
  c.rect(edge, top, full, winnerH)
  c.clip()
  fill(c, fade(c, edge, width, p.wash, p.panel), edge, top, full, winnerH)
  if (image) {
    const x = width - edge - artW
    const h = (artW * image.height) / image.width
    c.drawImage(image, x, top - Math.max(0, h - winnerH) * 0.3, artW, h)
    const [solid, clear] = [p.panel, p.panel + '00']
    fill(c, fade(c, x, x + 260, solid, clear), x - 1, top, 262, winnerH)
    if (page.caption) {
      const strip = top + winnerH - 60
      fill(c, fade(c, x, x + 120, clear, solid + 'd9'), x, strip, artW, 60)
    }
  }
  if (page.emblem) {
    // The header mark, twice the size and centred in the art space.
    c.save()
    c.translate(width - edge - artW / 2 - 214, top + winnerH / 2 - 168)
    c.scale(2, 2)
    const own = palette(page.emblem)
    insignia(c, name, own, art.get('$emblem'), page.emblem)
    c.restore()
  }
  fill(c, gold, edge, top, 8, winnerH)
  c.restore()
  const room = full - 92 - (image || page.emblem ? artW - 20 : 0)
  const x = edge + 46
  label(c, page.title.toUpperCase(), x, top + 52, room, 46, gold)
  const lines =
    textWidth(c, name, oneLine, 800) > room ? wrapped(c, name, twoLine) : [name]
  if (lines.length === 1) fitted(c, name, x, top + 162, room, 128, oneLine, 800)
  else {
    // Both lines take the size that fits the longer one.
    const longest = Math.max(
      ...lines.map((line) => textWidth(c, line, twoLine, 800))
    )
    const size = Math.min(twoLine, Math.floor((twoLine * room) / longest))
    lines.forEach((line, i) =>
      fitted(c, line, x, top + 128 + i * 74, room, size, oneLine, 800)
    )
  }
  label(c, points, x, top + 282, room, 58, gold)
  if (image && page.caption)
    label(
      c,
      page.caption,
      width - edge - 20,
      top + winnerH - 29,
      captionW,
      smallest,
      muted,
      'right'
    )
}

export function awards(
  c: Paint,
  page: AwardsPage,
  h: number,
  p: Palette,
  art: Art,
  style: GuildStyle
) {
  backdrop(c, h, p, art.get('$banner'))
  insignia(c, page.guild, p, art.get('$crest') ?? art.get('$fallback'), style)
  fitted(c, page.guild, 206, 84, 590, 62, 44, 800)
  label(c, 'SEASON ' + page.season, 1153, 109, 308, 46, p.trim, 'right')
  fill(c, fade(c, 12, 1188, p.light, p.primary, p.trim), 12, headerH, 1176, 4)
  winner(c, page, art, p)
  const others = page.podium.slice(1)
  const w = (width - 2 * edge - gap * (others.length - 1)) / others.length
  others.forEach(({ name, points }, i) => {
    const x = edge + i * (w + gap)
    const y = top + winnerH + gap
    fill(c, p.panel, x, y, w, placeH)
    fill(c, medals[i + 1]!, x, y, 8, placeH)
    medal(c, i + 1, x + 66, y + placeH / 2)
    const room = w - 142
    const long = textWidth(c, name, smallest, 800) > room
    const lines = long ? wrapped(c, name, smallest) : [name]
    if (lines.length === 1) {
      fitted(c, name, x + 124, y + 48, room, 58, smallest, 800)
      label(c, points, x + 124, y + 107, room, 48, muted)
      return
    }
    lines.forEach((line, n) =>
      fitted(c, line, x + 124, y + 32 + n * 42, room, smallest, smallest, 800)
    )
    label(c, points, x + 124, y + 119, room, smallest, muted)
  })
}
