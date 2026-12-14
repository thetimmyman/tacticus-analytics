import { describe, expect, it } from 'vitest'
import { roadmapItem } from '@/app/(public)/community/roadmap/roadmap-items'

const release = {
  display_name: 'Sample release',
  description: 'Sample description',
  release_stage: 'public',
  route: '/wars'
}

describe('roadmap destinations', () => {
  it('only offers recognized workspace destinations and does not send through the source record', () => {
    const item = roadmapItem(
      { ...release, ...{ feature_key: 'example', sort_order: 1 } },
      'guest'
    )
    expect(item).toEqual({
      name: 'Sample release',
      summary: 'Sample description',
      stage: 'public',
      href: '/wars',
      note: null
    })
    expect(
      roadmapItem({ ...release, route: '/guild-management/war' }, 'leader')
        ?.href
    ).toBe('/wars')
    for (const route of [
      '/not-a-page',
      '/admin/feature-releases',
      '/wars/archive',
      '//example.invalid',
      'https://example.invalid/',
      null
    ]) {
      const fallback = roadmapItem({ ...release, route }, 'leader')
      expect(fallback?.name).toBe('Sample release')
      expect(fallback?.note).toBe('No direct page')
      expect(fallback?.href).toBeNull()
    }
  })
  it('uses distinct stages without advertising links to experimental or unlisted work', () => {
    expect(
      roadmapItem({ ...release, release_stage: 'other' }, 'guest')
    ).toBeNull()
    for (const stage of ['alpha', 'coming_soon']) {
      const item = roadmapItem({ ...release, release_stage: stage }, 'leader')
      expect(item?.href).toBeNull()
      expect(item?.note).toBeNull()
    }
    expect(
      roadmapItem({ ...release, release_stage: 'beta' }, 'member')?.href
    ).toBe('/wars')
  })
  it('keeps role restrictions and membership guidance even when a user cannot open a feature', () => {
    for (const route of [
      '/token-usage',
      '/roster-development',
      '/boss-assignments/season'
    ]) {
      const row = { ...release, route }
      expect(roadmapItem(row, 'member')).toMatchObject({
        href: null,
        note: 'Officers and leaders'
      })
      expect(roadmapItem(row, 'guest')).toMatchObject({
        href: route,
        note: 'Officers and leaders'
      })
      expect(roadmapItem(row, 'officer')?.href).toBe(route)
      expect(roadmapItem(row, 'leader')?.href).toBe(route)
      expect(roadmapItem(row, 'inactive')?.href).toBeNull()
    }
    expect(roadmapItem(release, 'inactive')).toMatchObject({
      href: null,
      note: 'Active membership required'
    })
    expect(
      roadmapItem({ ...release, route: '/war-explorer' }, 'member')?.href
    ).toBe('/war-explorer')
  })
})
