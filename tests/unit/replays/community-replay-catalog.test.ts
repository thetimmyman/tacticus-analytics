import { beforeEach, describe, expect, it, vi } from 'vitest'

const { dbMock } = vi.hoisted(() => ({ dbMock: vi.fn() }))

vi.mock('@/app/lib/db', () => ({ db: dbMock }))

import {
  loadCommunityReplayFacets,
  loadCommunityReplayPage
} from '@/app/lib/replays/community-replay-catalog'
import { TERMINUS_SOURCE_SYSTEM } from '@/app/lib/replays/replay-source'
import {
  isCatalogSort,
  type CommunityReplay,
  readReplayQuery,
  changeReplayQuery,
  resetReplayQuery,
  replayComparison,
  boardLabel,
  sourceLabel
} from '@/app/lib/replays/community-replay-catalog-shared'

type QueryResult = {
  data: Array<Record<string, unknown>>
  error: { message: string; code?: string } | null
  count?: number | null
}

const queryDouble = (result: QueryResult) => {
  const calls: Array<[string, ...unknown[]]> = []
  const query: Record<string, unknown> = {
    then: (resolve: (value: QueryResult) => unknown) =>
      Promise.resolve(result).then(resolve)
  }

  for (const method of [
    'select',
    'eq',
    'not',
    'contains',
    'like',
    'or',
    'order',
    'range',
    'limit'
  ]) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, ...args])
      return query
    }
  }

  return { calls, query }
}

describe('community replay catalog source boundary', () => {
  beforeEach(() => dbMock.mockReset())

  it('always scopes catalog rows to Terminus Maximus', async () => {
    const { calls, query } = queryDouble({ data: [], error: null, count: 0 })
    dbMock.mockResolvedValue({ from: () => query })

    await loadCommunityReplayPage({ search: 'Magnus,*(test)' })

    expect(calls).toContainEqual([
      'eq',
      'source_system',
      TERMINUS_SOURCE_SYSTEM
    ])
    expect(calls.find(([method]) => method === 'or')?.[1]).toBe(
      'title.ilike.%Magnus test%,boss_id.ilike.%Magnus test%'
    )
  })

  it('uses the same source boundary for facet counts', async () => {
    const { calls, query } = queryDouble({ data: [], error: null })
    dbMock.mockResolvedValue({ from: () => query })

    await loadCommunityReplayFacets()

    expect(calls).toContainEqual([
      'eq',
      'source_system',
      TERMINUS_SOURCE_SYSTEM
    ])
  })

  it('links raw boss identifiers to the canonical playbook slug', async () => {
    const { query } = queryDouble({
      data: [
        {
          id: 'replay-1',
          boss_id: 'AvatarOfKhaine',
          title: 'Clean run'
        }
      ],
      error: null,
      count: 1
    })
    dbMock.mockResolvedValue({ from: () => query })

    const page = await loadCommunityReplayPage({})

    expect(page.replays[0]?.href).toBe(
      '/boss-playbooks/avatar-of-khaine?replay=replay-1'
    )
  })

  it('filters by host and opens only links on a known host', async () => {
    const hash = 'ab'.repeat(32)
    const { calls, query } = queryDouble({
      data: [
        {
          id: 'battle',
          external_key: 'raidman:' + hash,
          source_published_at: '2026-12-03T23:30:00Z',
          source_date_basis: 'battle',
          video_url:
            'https://tacticus-raidman.com/public/replays/' +
            hash.toUpperCase() +
            '?utm=x'
        },
        { id: 'no-key', external_key: null, video_url: 'https://example.com/x' }
      ],
      error: null,
      count: 2
    })
    dbMock.mockResolvedValue({ from: () => query })

    const { replays } = await loadCommunityReplayPage(
      { source: 'raidman' },
      { sort: 'recent' }
    )

    expect(calls).toContainEqual(['like', 'external_key', 'raidman:%'])
    expect(calls.find(([method]) => method === 'order')?.[1]).toBe(
      'source_published_at'
    )
    expect(replays[0]).toMatchObject({
      host: 'raidman',
      videoUrl: 'https://tacticus-raidman.com/public/replays/' + hash
    })
    expect(sourceLabel(replays[0]!)).toBe('Raidman · Battle 3 Dec 2026')
    expect(replays[1]).toMatchObject({ host: null, videoUrl: null })
    expect(sourceLabel(replays[1]!)).toBe('')
  })

  it('accepts only own sort-registry keys', () => {
    expect(isCatalogSort('damage')).toBe(true)
    expect(isCatalogSort('toString')).toBe(false)
    expect(isCatalogSort('__proto__')).toBe(false)
  })
})

describe('Replay library reads', () => {
  beforeEach(() => dbMock.mockReset())

  it('combines exact unit selection with the linked map and uses a stable second page', async () => {
    const { query, calls } = queryDouble({
      data: [{ id: 'last' }],
      error: null,
      count: 49
    })
    dbMock.mockResolvedValue({ from: () => query })
    const result = await loadCommunityReplayPage(
      { board: 'GB_Example_01', unit: 'Example Unit' },
      { page: 2 }
    )
    expect(calls).toContainEqual(['eq', 'map_id', 'GB_Example_01'])
    expect(calls).toContainEqual(['contains', 'units', ['Example Unit']])
    expect(calls).toContainEqual(['order', 'id', { ascending: true }])
    expect(calls).toContainEqual(['range', 48, 95])
    expect(result).toMatchObject({ total: 49, page: 2, loadFailed: false })
  })
  it('counts unique units per replay and reads all visible filter choices across narrow server pages', async () => {
    const first = queryDouble({
      data: [
        {
          id: 'one',
          boss_id: 'Example',
          map_id: 'GB_Example_02',
          units: ['Calgar', 'Calgar'],
          is_featured: true
        }
      ],
      count: 2,
      error: null
    })
    const second = queryDouble({
      data: [
        {
          id: 'two',
          boss_id: 'Example',
          map_id: 'GB_Example_01',
          units: ['Calgar', 'Bellator'],
          encounter_role: 'boss'
        }
      ],
      count: 2,
      error: null
    })
    const from = vi
      .fn()
      .mockReturnValueOnce(first.query)
      .mockReturnValueOnce(second.query)
    dbMock.mockResolvedValue({ from })
    const facets = await loadCommunityReplayFacets()
    expect(facets.units).toEqual([
      { value: 'Bellator', count: 1 },
      { value: 'Calgar', count: 2 }
    ])
    expect(facets.boards).toEqual([
      { value: 'GB_Example_01', count: 1 },
      { value: 'GB_Example_02', count: 1 }
    ])
    expect(facets.roles).toEqual([{ value: 'boss', count: 1 }])
    expect(facets.featured).toBe(1)
    expect(second.calls).toContainEqual([
      'eq',
      'source_system',
      TERMINUS_SOURCE_SYSTEM
    ])
    expect(second.calls).toContainEqual(['range', 1, 1000])
  })
  it('distinguishes a missing count or truncated page from a real empty result', async () => {
    const missing = queryDouble({ data: [], error: null, count: null })
    const partial = queryDouble({
      data: [{ id: 'one' }],
      error: null,
      count: 2
    })
    const empty = queryDouble({ data: [], error: null, count: 0 })
    const from = vi
      .fn()
      .mockReturnValueOnce(missing.query)
      .mockReturnValueOnce(partial.query)
      .mockReturnValueOnce(empty.query)
    dbMock.mockResolvedValue({ from })
    expect((await loadCommunityReplayPage({})).loadFailed).toBe(true)
    expect((await loadCommunityReplayPage({})).loadFailed).toBe(true)
    expect((await loadCommunityReplayPage({})).loadFailed).toBe(false)
  })
  it('separates an out-of-range page from a failed catalog read and a failed facet read', async () => {
    const stale = queryDouble({
      data: [],
      error: { message: 'Page out of range', code: 'PGRST103' }
    })
    const failed = queryDouble({ data: [], error: { message: 'Try later' } })
    dbMock.mockResolvedValue({
      from: vi
        .fn()
        .mockReturnValueOnce(stale.query)
        .mockReturnValueOnce(failed.query)
    })
    expect((await loadCommunityReplayPage({}, { page: 9 })).outOfRange).toBe(
      true
    )
    expect((await loadCommunityReplayFacets()).loadFailed).toBe(true)
  })
})

const clip: CommunityReplay = {
  id: 'alpha',
  title: 'First example',
  bossId: 'Magnus',
  bossName: 'Magnus the Red',
  damage: 45000,
  season: '110',
  raritySet: 'L2',
  difficulty: null,
  encounterRole: 'boss',
  mapId: 'GB_Example_1',
  units: ['Bellator', 'Calgar'],
  isFeatured: false,
  visibility: 'public',
  videoUrl: null,
  host: null,
  sourceDate: null,
  dateBasis: null,
  tags: [],
  href: '/boss-playbooks/magnus'
}
describe('Replay links and results', () => {
  it('keeps a linked board, unit, query and sort through paging, and starts a new search on the first page', () => {
    const source =
      'boss=Magnus&board=GB_Example_1&role=boss&q=team&unit=Bellator&sort=recent&view=raid&page=3'
    const next = changeReplayQuery(source, { page: '4' })
    expect(readReplayQuery(new URLSearchParams(next))).toMatchObject({
      page: 4,
      sort: 'recent',
      filters: {
        boss: 'Magnus',
        board: 'GB_Example_1',
        role: 'boss',
        search: 'team',
        unit: 'Bellator'
      }
    })
    const cleared = changeReplayQuery(next, { board: null, unit: 'Calgar' })
    expect(new URLSearchParams(cleared).has('board')).toBe(false)
    expect(new URLSearchParams(cleared).has('page')).toBe(false)
    expect(new URLSearchParams(cleared).get('unit')).toBe('Calgar')
    expect(resetReplayQuery(cleared)).toBe('sort=recent&view=raid')
  })
  it('trims text and ignores invalid sort and page values', () => {
    const result = readReplayQuery(
      new URLSearchParams(
        'page=3bad&sort=unknown&unit=%20Bellator%20&source=vimeo&featured=0'
      )
    )
    expect(result).toMatchObject({
      page: 1,
      sort: 'damage',
      filters: { unit: 'Bellator', source: null, featuredOnly: false }
    })
    expect(boardLabel('GB_ExampleBoss_01')).toBe('Example Boss 01')
  })
  it('shows the difference between comparable hits and keeps an actual zero distinct from missing damage', () => {
    expect(replayComparison(clip, { ...clip, id: 'beta', damage: 0 })).toEqual({
      difference: 45000
    })
    expect(
      replayComparison(clip, { ...clip, id: 'beta', damage: 45000 })
    ).toEqual({ difference: 0 })
    expect(
      replayComparison(clip, { ...clip, id: 'beta', damage: null })
    ).toEqual({ reason: 'Damage unavailable' })
  })
  it('keeps different or incomplete encounters side by side without suggesting like-for-like damage', () => {
    for (const patch of [
      { mapId: null },
      { season: '111' },
      { bossId: 'Other' },
      { raritySet: 'M1' },
      { encounterRole: 'prime' }
    ]) {
      expect(
        replayComparison(clip, { ...clip, id: 'beta', ...patch })
      ).toHaveProperty('reason')
    }
  })
})
