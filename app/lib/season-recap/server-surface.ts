import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  createCanvas,
  GlobalFonts,
  loadImage,
  type Canvas
} from '@napi-rs/canvas'
import sharp from 'sharp'
import type { Surface } from '@/app/components/season-recap/surface'

const FAMILY = 'Roboto Condensed'
const FONT_FILES = 'node_modules/@fontsource/roboto-condensed/files'
const SUBSETS = [
  'latin',
  'latin-ext',
  'vietnamese',
  'cyrillic',
  'cyrillic-ext',
  'greek',
  'greek-ext'
]
const WEIGHTS = [500, 700, 800]
const MAX_REMOTE_BYTES = 8 * 1024 * 1024
const MAX_REMOTE_PIXELS = 40_000_000
const REMOTE_TIMEOUT_MS = 3000

let fonts: Promise<void> | undefined

async function registerFonts() {
  const root = path.join(process.cwd(), FONT_FILES)
  await Promise.all(
    SUBSETS.flatMap((subset) =>
      WEIGHTS.map(async (weight) => {
        const file = `roboto-condensed-${subset}-${weight}-normal.woff2`
        GlobalFonts.register(
          await readFile(/* turbopackIgnore: true */ path.join(root, file)),
          FAMILY
        )
      })
    )
  )
}

// A failed read is retried by the next recap instead of being remembered.
function ready() {
  fonts ??= registerFonts().catch((error: unknown) => {
    fonts = undefined
    throw error
  })
  return fonts
}

/** Site artwork only: a path can never leave public/images. */
export function publicImagePath(source: string) {
  const root = path.join(process.cwd(), 'public', 'images')
  const pathname = decodeURIComponent(source.split(/[?#]/, 1)[0]!)
  const file = path.normalize(path.join(process.cwd(), 'public', pathname))
  if (!file.startsWith(root + path.sep)) throw new Error('Image unavailable')
  return file
}

/** The public storage host is not reachable from the server's own network. */
export function internalImageUrl(source: string) {
  const url = new URL(source)
  const shared = process.env.NEXT_PUBLIC_SUPABASE_URL
  const internal = process.env.SUPABASE_URL
  if (shared && internal && url.origin === new URL(shared).origin)
    return new URL(url.pathname + url.search, internal).href
  return url.href
}

async function remoteImage(source: string) {
  const response = await fetch(internalImageUrl(source), {
    redirect: 'error',
    signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS)
  })
  if (!response.ok || !response.body) throw new Error('Image unavailable')
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > MAX_REMOTE_BYTES) throw new Error('Image too large')
    chunks.push(chunk)
  }
  return sharp(Buffer.concat(chunks), { limitInputPixels: MAX_REMOTE_PIXELS })
    .rotate()
    .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer()
}

/** Draws the same posters as the browser, for posts sent by the server. */
export async function serverSurface(): Promise<Surface> {
  await ready()
  return {
    canvas: (width, height) =>
      createCanvas(width, height) as unknown as HTMLCanvasElement,
    async image(source) {
      const data = source.startsWith('/')
        ? await readFile(/* turbopackIgnore: true */ publicImagePath(source))
        : await remoteImage(source)
      return (await loadImage(data)) as unknown as HTMLImageElement
    },
    async png(canvas) {
      const data = await (canvas as unknown as Canvas).encode('png')
      return new Blob([new Uint8Array(data)], { type: 'image/png' })
    }
  }
}
