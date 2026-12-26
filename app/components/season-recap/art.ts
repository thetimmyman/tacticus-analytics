import { resolveBossAssetPath } from '@/app/lib/resolvers/boss-assets'
import type { AwardsPage } from './awards'
import type { RecapPage } from './pages'
import type { GuildStyle } from './identity'
import { fill, ink, label, type Paint } from './canvas'
import { trimCrest } from './crest'
import type { Surface } from './surface'

export type Picture = HTMLImageElement | HTMLCanvasElement
export type Art = Map<string, Picture>

export async function portraits(
  page: RecapPage | AwardsPage,
  style: GuildStyle,
  surface: Surface
) {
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
  if (page.kind === 'awards') {
    if (page.boss) encounter('$boss', page.boss, 'portrait')
    const mark = page.emblem?.logo ?? page.emblem?.fallbackLogo
    if (mark) paths.set('$emblem', mark)
  } else if (page.kind === 'standings') {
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
      const image = await surface.image(path)
      const crest = ['$crest', '$fallback', '$emblem'].includes(key)
      art.set(key, crest ? trimCrest(image, surface.canvas) : image)
    })
  )
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    images,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, 3500)
    })
  ])
  clearTimeout(timer)
  return art
}

export function portrait(
  c: Paint,
  image: Picture | undefined,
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
