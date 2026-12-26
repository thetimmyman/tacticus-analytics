import { afterEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { guildStyle } from '@/app/components/season-recap/identity'
import { renderPoster } from '@/app/components/season-recap/render'
import {
  internalImageUrl,
  publicImagePath,
  serverSurface
} from '@/app/lib/season-recap/server-surface'

afterEach(() => vi.unstubAllEnvs())

async function size(page: Parameters<typeof renderPoster>[0]) {
  const surface = await serverSurface()
  const image = await renderPoster(
    page,
    'example.com',
    guildStyle('sample'),
    surface
  )
  expect(image.type).toBe('image/png')
  return sharp(Buffer.from(await image.arrayBuffer())).metadata()
}

describe('drawing recaps on the server', () => {
  it('draws the awards card, shorter when only one player scored', async () => {
    const podium = ['One', 'Two 한국 🔥', 'Three'.repeat(20)].map((name) => ({
      name,
      points: '3 points'
    }))
    const page = {
      kind: 'awards' as const,
      guild: 'Ferrum Wardens',
      season: 42,
      title: 'Veteran of the Long War',
      podium
    }
    const full = await size(page)
    const solo = await size({ ...page, podium: podium.slice(0, 1) })
    expect(full.width).toBe(solo.width)
    expect(full.height).toBeGreaterThan(solo.height ?? 0)
  })

  it('reads site artwork only from the public images folder', () => {
    expect(publicImagePath('/images/a.png?v=1')).toMatch(
      /public\/images\/a\.png$/
    )
    for (const path of ['/../package.json', '/images/%2e%2e/%2e%2e/.env'])
      expect(() => publicImagePath(path)).toThrow('Image unavailable')
  })

  it('loads stored crests through the internal address', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://data.example.com')
    vi.stubEnv('SUPABASE_URL', 'http://storage.internal:8000')
    expect(internalImageUrl('https://data.example.com/storage/a.png')).toBe(
      'http://storage.internal:8000/storage/a.png'
    )
    expect(internalImageUrl('https://other.example.com/a.png')).toBe(
      'https://other.example.com/a.png'
    )
  })
})
