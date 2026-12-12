import type { RecapPage } from './pages'
import { width, frame, footerH } from './canvas'
import { standings, standingsHeight } from './standings'
import { loopMap, mapHeight } from './loop-map'
import { bosses, bossesHeight } from './bosses'
import { portraits } from './art'

export async function renderPoster(page: RecapPage, brand: string) {
  const height =
    footerH +
    (page.kind === 'standings'
      ? standingsHeight(page)
      : page.kind === 'loops'
        ? mapHeight(page)
        : bossesHeight(page))
  const art = await portraits(page)
  // Stay within mobile canvas limits even for a full roster.
  const scale = Math.min(1.5, 4096 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(width * scale)
  canvas.height = Math.floor(height * scale)
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw new Error('Image unavailable')
  c.scale(scale, scale)
  frame(c, height, page.board, brand)
  if (page.kind === 'standings') standings(c, page)
  else if (page.kind === 'loops') loopMap(c, page, art)
  else bosses(c, page, art)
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
