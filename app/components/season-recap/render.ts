import type { RecapPage } from './pages'
import { width, frame, footerH } from './canvas'
import { standings, standingsHeight } from './standings'
import { loopMap, mapHeight } from './loop-map'
import { bosses, bossesHeight } from './bosses'
import { overall, overallHeight } from './overall'
import { palette, type GuildStyle } from './identity'
import { portraits } from './art'

export async function renderPoster(
  page: RecapPage,
  brand: string,
  style: GuildStyle
) {
  const height =
    footerH +
    (page.kind === 'standings'
      ? standingsHeight(page)
      : page.kind === 'loops'
        ? mapHeight(page)
        : page.kind === 'overall'
          ? overallHeight(page)
          : bossesHeight(page))
  const p = palette(style)
  const art = await portraits(page, style)
  // Stay within mobile canvas limits even for a full roster.
  const scale = Math.min(1.5, 4096 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(width * scale)
  canvas.height = Math.floor(height * scale)
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw new Error('Image unavailable')
  c.scale(scale, scale)
  frame(c, height, page.board, brand, p, art, style.emblem)
  if (page.kind === 'standings') standings(c, page, art, p)
  else if (page.kind === 'loops') loopMap(c, page, art, p)
  else if (page.kind === 'overall') overall(c, page, art, p)
  else bosses(c, page, art, p)
  try {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error('Image unavailable')),
        'image/png'
      )
    })
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}
