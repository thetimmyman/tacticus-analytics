import { resolveBossAssetPath } from '@/app/lib/resolvers/boss-assets'
import type { RecapPage } from './pages'
import type { GuildStyle } from './identity'
import { fill, ink, label, type Paint } from './canvas'

export type Art = Map<string, HTMLImageElement>

async function load(path: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.referrerPolicy = 'no-referrer'
  image.src = path
  await image.decode()
  if (!image.naturalWidth || !image.naturalHeight)
    throw new Error('Image unavailable')
  return image
}

export async function portraits(page: RecapPage, style: GuildStyle) {
  const art: Art = new Map()
  const paths = new Map<string, string>()
  if (style.logo) paths.set('$crest', style.logo)
  if (style.fallbackLogo) paths.set('$fallback', style.fallbackLogo)
  if (style.banner) paths.set('$banner', style.banner)
  function encounter(key: string, asset: string, kind: 'icon' | 'portrait') {
    if (!asset) return
    const path = resolveBossAssetPath(asset, kind)
    if (path?.startsWith('/images/')) paths.set(key, path)
  }
  function heroes(squad: string[]) {
    for (const id of squad) paths.set(id, '/images/portraits/' + id + '.webp')
  }
  if (page.kind === 'standings') {
    const focus = page.board.focus
    if (focus) {
      encounter('$boss', focus.assetName, 'portrait')
      heroes(focus.squad)
      focus.sides.forEach((side, i) =>
        encounter('$side' + i, side.name, 'icon')
      )
    }
  } else if (page.kind === 'bosses') {
    for (const stage of page.stages) {
      encounter(stage.level, stage.assetName, 'portrait')
      const clear = stage.clears[page.index]!
      clear.sides.forEach(({ name }, i) =>
        encounter(stage.level + ':' + i, name, 'icon')
      )
      heroes(clear.squad)
    }
  } else if (page.kind === 'overall') {
    for (const set of page.sets) {
      encounter(set.level, set.assetName, 'portrait')
      set.sides.forEach(({ name }, i) =>
        encounter(set.level + ':' + i, name, 'icon')
      )
      heroes(set.squad)
    }
  } else {
    for (const stage of page.raid.stages)
      encounter(stage.level, stage.assetName, 'icon')
  }
  // Missing portraits, a failed CORS check or an offline store must never
  // prevent sharing the report. Load independent artwork concurrently.
  const images = Promise.allSettled(
    Array.from(paths, async ([key, path]) => {
      art.set(key, await load(path))
    })
  )
  let timer: number | undefined
  await Promise.race([
    images,
    new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, 3500)
    })
  ])
  window.clearTimeout(timer)
  return art
}

export function portrait(
  c: Paint,
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  r: number,
  color: string,
  fallback: string
) {
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.strokeStyle = color
  c.lineWidth = 5
  c.stroke()
  c.clip()
  fill(c, ink, x - r, y - r, 2 * r, 2 * r)
  if (image) {
    const edge = Math.min(image.width, image.height)
    c.drawImage(
      image,
      (image.width - edge) / 2,
      (image.height - edge) * 0.25,
      edge,
      edge,
      x - r,
      y - r,
      2 * r,
      2 * r
    )
  } else label(c, fallback, x, y, r * 1.6, 21, color, 'center')
  c.restore()
}
