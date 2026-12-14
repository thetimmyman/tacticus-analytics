import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMetaAtlasRecommendations } from '@/app/(dashboard)/meta-atlas/hooks/useMetaAtlasRecommendations'
import type {
  BossData,
  CurrentSeasonBoss,
  MetaFilters
} from '@/app/(dashboard)/meta-atlas/types'

const avatar: CurrentSeasonBoss = {
  boss_type: 'avatar',
  boss_name: 'Avatar'
}

const filters: MetaFilters = {
  bosses: ['avatar'],
  current_season_bosses: [avatar],
  rarity_sets: ['L1'],
  rarity_sets_by_season: { '106': ['L1'] },
  seasons: ['106'],
  meta_teams: ['Admech'],
  current_season: '106',
  previous_season: '105',
  season_number: 106
}

const cachedGlobalData = new Map<string, BossData>([
  [
    'L1|avatar|0',
    {
      boss_type: 'avatar',
      boss_name: 'Avatar',
      boss_lookup_name: 'avatar',
      rarity_set: 'L1',
      encounter_index: 0,
      recommendations: [
        {
          team_hash: 'global-team',
          team_composition: 'Hero One, Hero Two, Hero Three',
          meta_team: 'Admech',
          rarity_set: 'L1',
          sub_boss_name: null,
          encounter_index: 0,
          damage_p90: 100,
          damage_p75: 90,
          damage_max: 120,
          damage_avg: 80,
          attack_count: 100,
          season: '106'
        }
      ],
      loading: false,
      error: null
    }
  ]
])

describe('useMetaAtlasRecommendations personalization cache isolation', () => {
  it('hides cached global chips and rows while Team Ideas waits for its private key', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    })
    const globalKey = [
      'bossRecommendationsBatch',
      'avatar',
      '106',
      10,
      20,
      'global'
    ]
    queryClient.setQueryData(globalKey, cachedGlobalData)

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result, rerender } = renderHook(
      ({ requirePersonalized }) =>
        useMetaAtlasRecommendations({
          filters,
          showAllBosses: false,
          bossFilter: '',
          resolveBoss: (bossType, bossName) => ({
            boss_type: bossType,
            boss_name: bossName || bossType
          }),
          selectedRaritySets: new Set(['L1']),
          selectedMetaTeams: new Set<string>(),
          currentSeason: '106',
          requirePersonalized,
          enabled: true
        }),
      { initialProps: { requirePersonalized: false }, wrapper }
    )

    expect(result.current.availableMetaTeams).toEqual(['Admech'])
    expect(result.current.groupedByRaritySet).toHaveLength(1)

    rerender({ requirePersonalized: true })

    expect(result.current.recsLoading).toBe(true)
    expect(result.current.availableMetaTeams).toEqual([])
    expect(result.current.groupedByRaritySet).toEqual([])
    expect(queryClient.getQueryData(globalKey)).toBe(cachedGlobalData)
  })
})

describe('Meta Atlas season evidence', () => {
  const archive = {
    ...filters,
    bosses: ['avatar', 'earlier'],
    seasons: ['106', '105']
  }
  const rec = cachedGlobalData.get('L1|avatar|0')!.recommendations[0]!
  function useArchive(
    bossFilter = '',
    season = '105',
    meta = '',
    selection: MetaFilters = archive
  ) {
    return useMetaAtlasRecommendations({
      filters: selection,
      currentSeason: season,
      bossFilter,
      selectedRaritySets: new Set(['L1']),
      selectedMetaTeams: new Set(meta ? [meta] : []),
      showAllBosses: false,
      enabled: true,
      resolveBoss: (boss_type, boss_name) => ({
        boss_type,
        boss_name: boss_name || boss_type
      })
    })
  }

  function setup(selection: MetaFilters = archive) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    return renderHook(
      ({ search, season, meta }) => useArchive(search, season, meta, selection),
      { wrapper, initialProps: { search: '', season: '105', meta: '' } }
    )
  }

  afterEach(() => vi.unstubAllGlobals())

  it('finds a previous boss and keeps its name when only a prime qualified', async () => {
    const fetchBatch = vi.fn(async (_path: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      return Response.json({
        results: Object.fromEntries(
          body.boss_types.map((boss: string) => [
            boss,
            {
              boss_name: boss === 'earlier' ? 'Previous challenger' : 'Avatar',
              boss_type: boss,
              error: null,
              recommendations:
                boss === 'earlier'
                  ? [
                      {
                        ...rec,
                        season: '105',
                        sub_boss_name: 'First prime',
                        encounter_index: 1
                      }
                    ]
                  : []
            }
          ])
        )
      })
    })
    vi.stubGlobal('fetch', fetchBatch)
    const { result, rerender } = setup()
    await waitFor(() =>
      expect(result.current.groupedByRaritySet).toHaveLength(1)
    )
    expect(result.current.groupedByRaritySet[0]).toMatchObject({
      bossName: 'Previous challenger',
      prime1: { boss_name: 'First prime' }
    })
    expect(result.current.seasonBosses.map((b) => b.boss_type)).toEqual([
      'earlier'
    ])
    rerender({ search: '  previous ', season: '105', meta: '' })
    expect(result.current.groupedByRaritySet).toHaveLength(1)
    rerender({ search: 'avatar', season: '105', meta: '' })
    expect(result.current.groupedByRaritySet).toEqual([])
    rerender({ search: '', season: '105', meta: 'Other' })
    expect(result.current.groupedByRaritySet).toEqual([])
    expect(result.current.availableMetaTeams).toEqual(['Admech'])
    expect(fetchBatch).toHaveBeenCalledTimes(1)
    expect(
      JSON.parse(String(fetchBatch.mock.calls[0]?.[1].body))
    ).toMatchObject({
      season: '105',
      boss_types: expect.arrayContaining(['earlier'])
    })
  })

  it('keeps a catalogue larger than the batch limit and does not duplicate a returning boss', async () => {
    const requests: string[][] = []
    vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      requests.push(body.boss_types)
      return Response.json({
        results: body.boss_types.includes('earlier')
          ? {
              earlier: {
                boss_name: 'Archive',
                boss_type: 'earlier',
                error: null,
                recommendations: [{ ...rec, season: '105' }]
              }
            }
          : {}
      })
    })
    const { result } = setup({
      ...archive,
      bosses: [
        'avatar',
        ...Array.from({ length: 49 }, (_, index) => 'boss-' + index),
        'earlier'
      ]
    })
    await waitFor(() =>
      expect(result.current.groupedByRaritySet).toHaveLength(1)
    )
    expect(requests.map((batch) => batch.length)).toEqual([50, 1])
    expect(requests.flat().filter((type) => type === 'avatar')).toHaveLength(1)
    expect(result.current.seasonBosses.map((b) => b.boss_type)).toEqual([
      'earlier'
    ])
  })

  it('distinguishes service failure from an empty season and retries in place', async () => {
    const fetchBatch = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ results: {} }))
    vi.stubGlobal('fetch', fetchBatch)
    const { result } = setup()
    await waitFor(() => expect(result.current.recsError).toBeTruthy())
    expect(result.current.recsLoading).toBe(false)
    await result.current.retryRecommendations()
    await waitFor(() => expect(result.current.recsError).toBeFalsy())
    expect(result.current.groupedByRaritySet).toEqual([])
    expect(fetchBatch).toHaveBeenCalledTimes(2)
  })
  it('keeps a failed prime separate from a successful main plan', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({
        results: {
          avatar: {
            ...avatar,
            boss_name: 'Avatar',
            recommendations: [
              rec,
              { ...rec, sub_boss_name: 'Prime', encounter_index: 1 }
            ],
            current_team: 'Main only',
            progressions: {
              'L1|0': { current_team: 'Main only', message: 'Main note' }
            },
            unavailable_progressions: ['L1|1']
          }
        }
      })
    )
    const { result } = setup()
    await waitFor(() =>
      expect(result.current.groupedByRaritySet).toHaveLength(1)
    )
    const group = result.current.groupedByRaritySet[0]!
    expect(group.main?.current_team).toBe('Main only')
    expect(group.prime1?.current_team).toBeFalsy()
    expect(group.prime1?.progression_error).toBeTruthy()
    expect(group.main?.progression_message).toBe('Main note')
  })
})
