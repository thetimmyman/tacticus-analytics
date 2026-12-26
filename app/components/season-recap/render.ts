import type { RecapPage } from './pages'
import { width, frame, footerH } from './canvas'
import { awards, awardsHeight, type AwardsPage } from './awards'
import { standings, standingsHeight } from './standings'
import { loopMap, mapHeight } from './loop-map'
import { bosses, bossesHeight } from './bosses'
import { overall, overallHeight } from './overall'
import { palette, type GuildStyle } from './identity'
import { portraits } from './art'
import { browserSurface, type Surface } from './surface'

function pageHeight(page: RecapPage | AwardsPage) {
  switch (page.kind) {
    case 'awards':
      return awardsHeight(page)
    case 'standings':
      return footerH + standingsHeight(page)
    case 'loops':
      return footerH + mapHeight(page)
    case 'overall':
      return footerH + overallHeight(page)
    case 'bosses':
      return footerH + bossesHeight(page)
  }
}

export async function renderPoster(
  page: RecapPage | AwardsPage,
  brand: string,
  style: GuildStyle,
  surface: Surface = browserSurface
) {
  const height = pageHeight(page)
  const p = palette(style)
  const art = await portraits(page, style, surface)
  // Stay within mobile canvas limits even for a full roster.
  const scale = Math.min(1.5, 4096 / height)
  const canvas = surface.canvas(
    Math.floor(width * scale),
    Math.floor(height * scale)
  )
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw new Error('Image unavailable')
  c.scale(scale, scale)
  if (page.kind === 'awards') awards(c, page, height, p, art, style)
  else {
    frame(c, height, page.board, brand, p, art, style)
    if (page.kind === 'standings') standings(c, page, art, p)
    else if (page.kind === 'loops') loopMap(c, page, art, p)
    else if (page.kind === 'overall') overall(c, page, art, p)
    else bosses(c, page, art, p)
  }
  try {
    return await surface.png(canvas)
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}
