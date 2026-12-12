import { resolveBossAssetPath } from '@/app/lib/resolvers/boss-assets'
import type { RecapPage } from './pages'
import { fill, ink, label, type Paint } from './canvas'

export type Art = Map<string, HTMLImageElement>

// Resolve only the application's portraits. Missing art never blocks sharing the data.
async function load(path: string) {
  const image = new Image()
  image.src = path
  await image.decode()
  return image
}

export async function portraits(page: RecapPage) {
  const art: Art = new Map()
  if (page.kind === 'standings') return art
  const paths = new Map<string, string>()
  const stages = page.kind === 'loops' ? page.raid.stages : page.stages
  for (const stage of stages) {
    const path = resolveBossAssetPath(
      stage.assetName,
      page.kind === 'loops' ? 'icon' : 'portrait'
    )
    if (path?.startsWith('/images/')) paths.set(stage.level, path)
    if (page.kind === 'bosses') {
      const clear = stage.clears[page.index]!
      clear.sides.forEach(({ name }, i) => {
        const side = resolveBossAssetPath(name, 'icon')
        if (side?.startsWith('/images/')) paths.set(stage.level + ':' + i, side)
      })
      const heroes = clear.squad
      for (const id of heroes)
        paths.set(id, '/images/portraits/' + id + '.webp')
    }
  }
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
