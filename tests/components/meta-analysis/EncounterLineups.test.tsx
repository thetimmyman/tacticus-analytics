import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { TeamComposition } from '@tacticus/app-core/meta-analysis.types'
import {
  assessCategories,
  categoryLabels,
  readSelection,
  selectionURL,
  encounters,
  knownStability
} from '@/app/(dashboard)/leaderboards/meta-analysis/_utils/analysis'
import { useMetaAnalysisData } from '@/app/(dashboard)/leaderboards/meta-analysis/_hooks/useMetaAnalysisData'

const make = (fields: Partial<TeamComposition> = {}): TeamComposition => ({
  compositionKey: 'example',
  compositionDisplay: 'Bellator',
  heroNames: ['Bellator'],
  category: 'Burst',
  categories: ['Burst'],
  battlesCount: 10,
  minDamage: 75000,
  maxDamage: 130000,
  avgDamage: 100000,
  medianDamage: 100000,
  standardDeviation: 30000,
  coefficientOfVariation: 30,
  stabilityRank: 'High',
  stabilityScore: 70,
  playerCount: 0,
  guildCount: 0,
  playerNames: [],
  guildCodes: [],
  rarity: 'Mythic',
  set: 1,
  season: '116',
  ...fields
})
describe('Global lineup measures', () => {
  it('retains an actual zero and leaves unknown stability unscored', () => {
    const unstable = make({
      stabilityScore: 0,
      stabilityRank: 'Low',
      coefficientOfVariation: 119
    })
    expect(knownStability(unstable)).toBe(0)
    expect(
      knownStability(
        make({
          stabilityScore: 0,
          stabilityRank: 'Medium',
          coefficientOfVariation: 0
        })
      )
    ).toBeNull()
    expect(
      knownStability(
        make({
          observed: {
            variation: null,
            minimum: null,
            p90: 500000,
            players: null,
            guilds: null
          }
        })
      )
    ).toBeNull()
  })
  it('uses the underlying number of attacks and avoids pretending every hit is an average', () => {
    const attacks = [
      make(),
      make({
        compositionKey: 'second',
        battlesCount: 30,
        avgDamage: 300000,
        stabilityRank: 'Low',
        coefficientOfVariation: 105,
        stabilityScore: 0
      })
    ]
    const summary = assessCategories(['Burst', 'Other'], attacks)
    expect(summary).toHaveLength(1)
    expect(summary[0]).toMatchObject({
      category: 'Burst',
      count: 2,
      attacks: 40,
      avgDamage: 250000,
      stability: 17.5
    })
  })
  it('excludes absent values from stability and never counts a repeated category twice', () => {
    const rows = [
      make({ categories: [' Burst ', 'Burst', 'Mechanical'] }),
      make({
        compositionKey: 'second',
        categories: [],
        stabilityRank: 'Medium',
        stabilityScore: 0,
        coefficientOfVariation: 0
      })
    ]
    expect(categoryLabels(rows[0]!)).toEqual(['Burst', 'Mechanical'])
    expect(categoryLabels(rows[1]!)).toEqual(['Burst'])
    const summary = assessCategories(['Burst', 'Mechanical'], rows)
    expect(summary[0]).toMatchObject({
      attacks: 20,
      stability: 70,
      knownAttacks: 10
    })
    expect(summary[1]).toMatchObject({ attacks: 10, stability: 70 })
  })
  it('handles very large samples without expanding one entry per hit', () => {
    const summary = assessCategories(
      ['Burst'],
      [make({ battlesCount: 5_000_000_000 })]
    )
    expect(summary[0]).toMatchObject({
      attacks: 5_000_000_000,
      avgDamage: 100000
    })
  })
  it('merges stage references with the recommendations and includes primes even when the main boss is absent', () => {
    const rows = encounters(
      { 'Mythic-0': 'Magnus', 'Legendary-2-side1': 'Typhus' },
      [
        {
          rarity: 'Mythic',
          set: 0,
          levelString: 'M1',
          bossName: 'Prime',
          rank: 1,
          encounterId: 2,
          composition: make()
        }
      ],
      ['Mythic', 'Legendary']
    )
    expect(rows.map((r) => [r.levelString, r.encounterId])).toEqual([
      ['M1', 0],
      ['M1', 2],
      ['L3', 1]
    ])
  })
  it('keeps a direct encounter in view and writes a reversible link without dropping season context', () => {
    const original = new URL(
      'https://example.org/leaderboards/meta-analysis?season=116&source=elsewhere&stage=L2&encounter=2&firstPass=1&view=lineups'
    )
    const choice = readSelection(original.searchParams)
    expect(choice).toMatchObject({
      stage: 'L2',
      encounter: 2,
      includeSinglePass: true,
      view: 'lineups'
    })
    const next = new URL(
      selectionURL(original, { ...choice, stage: 'M1', encounter: 1 }),
      original
    )
    expect(next.searchParams.get('season')).toBe('116')
    expect(next.searchParams.get('source')).toBe('elsewhere')
    expect(readSelection(next.searchParams)).toMatchObject({
      stage: 'M1',
      encounter: 1
    })
    expect(
      readSelection(new URLSearchParams('encounter=8&stage=XX9'))
    ).toMatchObject({ stage: 'all', encounter: 0 })
  })
})
const names = {
  'Mythic-0': 'Magnus',
  'Mythic-0-side1': 'First',
  'Mythic-1': 'Mortarion',
  'Mythic-1-side1': 'Typhus',
  'Legendary-0': 'Szarekh'
}
const observed = (rows: unknown[]) =>
  Response.json(
    { scope: 'global', data: rows },
    { headers: { 'x-meta-source': 'meta-atlas-rpc' } }
  )
const request = (url: string) => new URL(url, 'https://example.org')
const useData = (season = '116', stage = 'all', encounter = 0) =>
  useMetaAnalysisData({
    season,
    selectedRarities: ['Mythic', 'Legendary'],
    stage,
    encounter
  })
describe('Encounter requests', () => {
  let urls: string[] = []
  beforeEach(() => {
    urls = []
  })
  afterEach(() => vi.unstubAllGlobals())
  const base = (url: string) => {
    urls.push(url)
    if (url.includes('boss-names'))
      return Response.json(names, { headers: { 'X-Single-Pass-Stages': 'L1' } })
    if (url.includes('recommendations')) return observed([])
    return null
  }
  it('loads the directory and picks only until a lineup is requested', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => base(url) ?? observed([make()]))
    )
    const { result, rerender } = renderHook(
      ({ detail }) =>
        useMetaAnalysisData({
          season: '116',
          selectedRarities: ['Mythic', 'Legendary'],
          loadDetail: detail
        }),
      { initialProps: { detail: false } }
    )
    await waitFor(() => expect(result.current.recommendedLoading).toBe(false))
    expect(urls).toHaveLength(2)
    expect(result.current.detail).toBeNull()
    expect(result.current.availableLevels).toEqual(['M2', 'M1'])
    rerender({ detail: true })
    await waitFor(() =>
      expect(result.current.detail?.compositions).toHaveLength(1)
    )
    expect(urls).toHaveLength(3)
    rerender({ detail: false })
    rerender({ detail: true })
    await waitFor(() => expect(result.current.detail?.loading).toBe(false))
    expect(urls).toHaveLength(3)
  })
  it('keeps a late rarity response from replacing a more recent choice', async () => {
    let finish: ((value: Response) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('boss-names')) return Response.json(names)
        const rarity = request(url).searchParams.get('rarity')
        if (rarity === 'Mythic')
          return new Promise<Response>((resolve) => {
            finish = resolve
          })
        return observed([
          {
            rarity: 'Legendary',
            set: 0,
            levelString: 'L1',
            composition: make({ rarity: 'Legendary' })
          }
        ])
      })
    )
    const { result, rerender } = renderHook(
      ({ mythic }) =>
        useMetaAnalysisData({
          season: '116',
          selectedRarities: [mythic ? 'Mythic' : 'Legendary'],
          loadDetail: false
        }),
      { initialProps: { mythic: true } }
    )
    await waitFor(() => expect(finish).toBeTypeOf('function'))
    rerender({ mythic: false })
    await waitFor(() =>
      expect(result.current.recommendedTeams[0]?.rarity).toBe('Legendary')
    )
    await act(async () =>
      finish?.(
        observed([
          { rarity: 'Mythic', set: 1, levelString: 'M2', composition: make() }
        ])
      )
    )
    expect(result.current.availableLevels).toEqual(['L1'])
    expect(result.current.recommendedTeams[0]?.rarity).toBe('Legendary')
  })
  it('opens only one encounter at first and switches without refetching the entire directory', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => base(url) ?? observed([make()]))
    )
    const { result, rerender } = renderHook(
      ({ stage, encounter }) => useData('116', stage, encounter),
      { initialProps: { stage: 'all', encounter: 0 } }
    )
    await waitFor(() =>
      expect(result.current.detail?.compositions).toHaveLength(1)
    )
    expect(urls).toHaveLength(3)
    expect(result.current.detail?.levelString).toBe('M2')
    expect(result.current.singlePassStages).toEqual(['L1'])
    rerender({ stage: 'M1', encounter: 1 })
    await waitFor(() => expect(result.current.detail?.bossName).toBe('First'))
    await waitFor(() =>
      expect(result.current.detail?.compositions).toHaveLength(1)
    )
    expect(urls).toHaveLength(4)
    expect(request(urls.at(-1)!).searchParams.get('encounterId')).toBe('1')
    expect(urls.some((url) => url.includes('guildFilter'))).toBe(false)
  })
  it('cannot render a slow result from the old season over the active one', async () => {
    let finish: ((value: Response) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const directory = base(url)
        if (directory) return directory
        if (request(url).searchParams.get('season') === '116')
          return new Promise<Response>((resolve) => {
            finish = resolve
          })
        return observed([make({ season: '117' })])
      })
    )
    const { result, rerender } = renderHook(({ season }) => useData(season), {
      initialProps: { season: '116' }
    })
    await waitFor(() => expect(finish).toBeTypeOf('function'))
    rerender({ season: '117' })
    await waitFor(() =>
      expect(result.current.detail?.compositions[0]?.season).toBe('117')
    )
    await act(async () => {
      finish?.(observed([make()]))
    })
    expect(result.current.detail?.compositions[0]?.season).toBe('117')
  })
  it('reports a failed directory and recommendations separately and recovers in place', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        fail
          ? Response.json({ error: 'private reason' }, { status: 503 })
          : (base(url) ?? observed([make()]))
      )
    )
    const { result } = renderHook(() => useData())
    await waitFor(() => expect(result.current.directoryFailed).toBe(true))
    expect(result.current.recommendedSource).toBe('fallback-error')
    fail = false
    act(() => result.current.fetchAllData())
    await waitFor(() =>
      expect(result.current.detail?.compositions).toHaveLength(1)
    )
    expect(result.current.directoryFailed).toBe(false)
  })
  it('keeps results from the same encounter during a failed refresh', async () => {
    let fail = false
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (url: string) =>
          base(url) ??
          (fail ? Response.json({}, { status: 500 }) : observed([make()]))
      )
    )
    const { result } = renderHook(() => useData())
    await waitFor(() =>
      expect(result.current.detail?.compositions).toHaveLength(1)
    )
    fail = true
    act(() => result.current.fetchAllData())
    await waitFor(() =>
      expect(result.current.detail?.source).toBe('fallback-error')
    )
    expect(result.current.detail?.compositions).toHaveLength(1)
  })
})
