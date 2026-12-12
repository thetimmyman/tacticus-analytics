import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useTokenUsageData } from '@/app/components/token-usage/hooks/useTokenUsageData'
import type { Rarity } from '@/app/lib/config'

const rpcMock = vi.fn()

vi.mock('@/app/lib/db/client', () => ({
  assertClientSession: vi.fn(),
  dbClient: () => ({ rpc: rpcMock })
}))

vi.mock('@tacticus/app-core/performance-monitor', () => ({
  logQuery: vi.fn()
}))

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false }
    }
  })
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

describe('useTokenUsageData', () => {
  beforeEach(() => {
    rpcMock.mockResolvedValue({
      data: [
        {
          display_name: 'Leader',
          tokens_used: 11,
          boss_tokens: 11,
          prime_tokens: 0,
          max_possible: 12,
          burned_tokens: 0
        },
        {
          display_name: 'Follower',
          tokens_used: 10,
          boss_tokens: 10,
          prime_tokens: 0,
          max_possible: 12,
          burned_tokens: 9
        }
      ],
      error: null
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/guild-tokens?')) {
          return {
            ok: true,
            json: async () => ({
              players: [
                {
                  display_name: 'Leader',
                  tokens_available: 1,
                  token_next_in_seconds: null,
                  bombs_available: 0,
                  bomb_next_in_seconds: null
                },
                {
                  display_name: 'Follower',
                  tokens_available: 1,
                  token_next_in_seconds: 6 * 60 * 60,
                  bombs_available: 0,
                  bomb_next_in_seconds: null
                }
              ]
            })
          }
        }
        if (url.startsWith('/api/members/token-usage/battles?')) {
          return {
            ok: true,
            json: async () => []
          }
        }
        throw new Error(`Unexpected fetch: ${url}`)
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('passes token cooldowns through the real merge path for burned-token parity', async () => {
    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'test',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    const follower = result.current.players.find(
      (player) => player.displayName === 'Follower'
    )
    expect(follower?.burnedTokensUsage).toBe(0)
    expect(follower?.burnedTokens).toBe(0)
    expect(result.current.availabilityRows).toHaveLength(2)
    expect(result.current.availabilityRows[0]?.display_name).toBe('Leader')
  })

  it('uses player_id before display name when merging duplicate-name token rows', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          player_id: 'p1',
          display_name: 'Twin',
          tokens_used: 11,
          boss_tokens: 11,
          prime_tokens: 0,
          max_possible: 12
        },
        {
          player_id: 'p2',
          display_name: 'Twin',
          tokens_used: 10,
          boss_tokens: 10,
          prime_tokens: 0,
          max_possible: 12
        }
      ],
      error: null
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/guild-tokens?')) {
          return {
            ok: true,
            json: async () => ({
              players: [
                {
                  player_id: 'p1',
                  display_name: 'Twin',
                  tokens_available: 1,
                  token_next_in_seconds: null,
                  bombs_available: 0,
                  bomb_next_in_seconds: null
                },
                {
                  player_id: 'p2',
                  display_name: 'Twin',
                  tokens_available: 1,
                  token_next_in_seconds: 6 * 60 * 60,
                  bombs_available: 0,
                  bomb_next_in_seconds: null
                }
              ]
            })
          }
        }
        if (url.startsWith('/api/members/token-usage/battles?')) {
          return {
            ok: true,
            json: async () => [
              {
                userId: 'p1',
                displayName: 'Twin',
                Season: '103',
                damageType: 'Battle',
                rarity: 'Legendary',
                damageDealt: 1,
                Name: 'Boss',
                encounterId: 0,
                loopIndex: 1
              },
              {
                userId: 'p2',
                displayName: 'Twin',
                Season: '103',
                damageType: 'Battle',
                rarity: 'Legendary',
                damageDealt: 1,
                Name: 'Boss',
                encounterId: 0,
                loopIndex: 1
              }
            ]
          }
        }
        throw new Error(`Unexpected fetch: ${url}`)
      })
    )

    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'test',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    const leader = result.current.players.find(
      (player) => player.userId === 'p1'
    )
    const follower = result.current.players.find(
      (player) => player.userId === 'p2'
    )
    expect(leader?.totalTokens).toBe(11)
    expect(leader?.burnedTokens).toBe(0)
    expect(follower?.totalTokens).toBe(10)
    expect(follower?.burnedTokens).toBe(0)
  })

  it('does not mutate the selected rarity array while building the query key', async () => {
    const selectedRarities: Rarity[] = ['Mythic', 'Legendary']

    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'test',
          season: '103',
          selectedRarities
        }),
      { wrapper }
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(selectedRarities).toEqual(['Mythic', 'Legendary'])
  })

  it('passes the query abort signal to token and battle fetches', async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = String(input)
        if (url.startsWith('/api/guild-tokens?')) {
          return {
            ok: true,
            json: async () => ({ players: [] })
          }
        }
        if (url.startsWith('/api/members/token-usage/battles?')) {
          return {
            ok: true,
            json: async () => []
          }
        }
        throw new Error(`Unexpected fetch: ${url}`)
      }
    )
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'test',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    const guildTokensCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith('/api/guild-tokens?')
    )
    const battleHistoryCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith('/api/members/token-usage/battles?')
    )

    expect(guildTokensCall?.[1]?.signal).toBeInstanceOf(AbortSignal)
    expect(battleHistoryCall?.[1]?.signal).toBeInstanceOf(AbortSignal)
  })

  it('overlays pace rows onto envelope projections, per row, with envelope fallback', async () => {
    rpcMock.mockImplementation(async (fn: string) => {
      if (fn === 'get_guild_season_forecast') {
        return {
          data: {
            season: {
              number: 103,
              starts_at: '2026-07-01T00:00:00Z',
              ends_at: '2026-08-01T00:00:00Z',
              seconds_remaining: 86400
            },
            tokens: {
              available_now: 2,
              yet_to_regen: 2,
              capacity: 4,
              cap_bound_players: 0,
              estimated_cap_waste: 0
            },
            bombs: { available_now: 0, yet_to_regen: 0, capacity: 2 },
            per_player: [
              {
                player_id: 'p1',
                display_name: 'Leader',
                tokens_now: 2,
                next_token_seconds: 3600,
                tokens_will_regen: 1,
                tokens_at_season_end: 3,
                will_cap: false,
                estimated_cap_waste: 0
              },
              {
                player_id: 'p2',
                display_name: 'Follower',
                tokens_now: 1,
                next_token_seconds: 3600,
                tokens_will_regen: 1,
                tokens_at_season_end: 2,
                will_cap: true,
                estimated_cap_waste: 4
              }
            ]
          },
          error: null
        }
      }
      return {
        data: [
          {
            player_id: 'p1',
            display_name: 'Leader',
            tokens_used: 11,
            boss_tokens: 11,
            prime_tokens: 0,
            max_possible: 12
          },
          {
            player_id: 'p2',
            display_name: 'Follower',
            tokens_used: 10,
            boss_tokens: 10,
            prime_tokens: 0,
            max_possible: 12
          }
        ],
        error: null
      }
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/guild-tokens?')) {
          return {
            ok: true,
            json: async () => ({
              players: [
                {
                  player_id: 'p1',
                  display_name: 'Leader',
                  tokens_available: 1,
                  token_next_in_seconds: null,
                  bombs_available: 0,
                  bomb_next_in_seconds: null
                },
                {
                  player_id: 'p2',
                  display_name: 'Follower',
                  tokens_available: 1,
                  token_next_in_seconds: 6 * 60 * 60,
                  bombs_available: 0,
                  bomb_next_in_seconds: null
                }
              ]
            })
          }
        }
        if (url.startsWith('/api/members/token-usage/battles?')) {
          return { ok: true, json: async () => [] }
        }
        if (url.startsWith('/api/season-forecast/outlook?')) {
          return {
            ok: true,
            json: async () => ({
              projection: null,
              players: [
                {
                  playerId: 'p1',
                  displayName: 'Leader',
                  tokensUsed: 11,
                  tokensRemaining: 17.4,
                  projectedWaste: 4.6,
                  atCapRisk: true
                }
              ]
            })
          }
        }
        throw new Error(`Unexpected fetch: ${url}`)
      })
    )

    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'test',
          season: '103',
          selectedRarities: [],
          enableForecast: true
        }),
      { wrapper }
    )

    await waitFor(() => expect(result.current.loading).toBe(false))

    const leader = result.current.players.find((p) => p.userId === 'p1')
    const follower = result.current.players.find((p) => p.userId === 'p2')

    expect(leader?.projection).toMatchObject({
      tokens_at_season_end: 17,
      will_cap: true,
      estimated_cap_waste: 5,
      tokens_now: 2,
      tokens_will_regen: 1
    })
    expect(follower?.projection).toMatchObject({
      tokens_at_season_end: 2,
      will_cap: true,
      estimated_cap_waste: 4
    })
  })

  it('propagates aborted token fetches instead of converting them to fallback rows', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/guild-tokens?')) {
          throw abortError
        }
        if (url.startsWith('/api/members/token-usage/battles?')) {
          return {
            ok: true,
            json: async () => []
          }
        }
        throw new Error(`Unexpected fetch: ${url}`)
      })
    )

    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'test',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )

    await waitFor(() => expect(result.current.error).toBe(abortError))
  })
  it('filters measured battles locally without changing full-season pace, forecasts, or refetching availability', async () => {
    const member = {
      player_id: 'example-one',
      display_name: 'Atlas',
      tokens_used: 9,
      boss_tokens: 6,
      prime_tokens: 3,
      tokens_available: 1
    }
    rpcMock.mockResolvedValue({ data: [member], error: null })
    const battles = ['Legendary', 'Legendary', 'Mythic'].map((rarity, i) => ({
      Season: '103',
      userId: member.player_id,
      displayName: member.display_name,
      Name: i === 2 ? 'Magnus' : 'Mortarion',
      rarity,
      encounterId: i === 2 ? 1 : 0,
      damageDealt: 10 + i,
      loopIndex: i
    }))
    const previous = Array.from({ length: 5 }, (_, index) => ({
      ...battles[2],
      Season: String(98 + index)
    }))
    const fetch = vi.fn(async (input: RequestInfo | URL) =>
      Response.json(
        String(input).includes('/battles?')
          ? [...battles, ...previous]
          : { players: [member] }
      )
    )
    vi.stubGlobal('fetch', fetch)
    const { result, rerender } = renderHook(
      (tiers: Rarity[]) =>
        useTokenUsageData({
          guildCode: 'example',
          season: '103',
          selectedRarities: tiers
        }),
      { initialProps: [] as Rarity[], wrapper }
    )
    await waitFor(() => expect(result.current.players).toHaveLength(1))
    const full = result.current.players[0]!
    expect(full.totalTokens).toBe(9)
    rerender(['Mythic'])
    expect(result.current.loading).toBe(false)
    expect(result.current.players[0]).toEqual(full)
    expect(result.current.totalStats.totalTokens).toBe(9)
    expect(result.current.matchingPlayers[0]).toMatchObject({
      totalTokens: 1,
      primeTokens: 1,
      bossTokens: 0,
      efficiency: 12,
      historicalAvg: 1,
      burnedTokensUsage: full.burnedTokensUsage
    })
    expect(result.current.bossDistribution).toMatchObject([
      { bossName: 'Primes', tokenCount: 1, percentage: 100 }
    ])
    rerender(['Rare'])
    expect(result.current.matchingPlayers[0]?.totalTokens).toBe(0)
    expect(result.current.bossDistribution).toEqual([])
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(rpcMock).toHaveBeenCalledTimes(1)
  })
  it('does not borrow a balance or totals from another member with a matching name', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          player_id: 'one',
          display_name: 'Echo',
          tokens_used: 12,
          tokens_available: 2
        }
      ],
      error: null
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('/battles?')
          ? Response.json([
              {
                Season: '103',
                userId: 'two',
                displayName: 'Echo',
                rarity: 'Epic',
                Name: 'Magnus',
                damageDealt: 15
              }
            ])
          : Response.json({
              players: [
                { player_id: 'one', display_name: 'Echo', tokens_available: 2 }
              ]
            })
      )
    )
    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'example',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )
    await waitFor(() => expect(result.current.players).toHaveLength(2))
    const second = result.current.players.find(
      (player) => player.userId === 'two'
    )
    expect(second?.totalTokens).toBe(1)
    expect(second?.tokensAvailable).toBeUndefined()
    expect(result.current.totalStats.totalTokens).toBe(13)
  })
  it('retains totals and reports a missing battle history separately', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('/battles?')
          ? new Response(null, { status: 503 })
          : Response.json({ players: [] })
      )
    )
    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'example',
          season: '103',
          selectedRarities: ['Mythic']
        }),
      { wrapper }
    )
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.totalStats.totalTokens).toBe(21)
    expect(result.current.historyUnavailable).toBe(true)
    expect(result.current.matchingPlayers).toEqual([])
    expect(result.current.error).toBeNull()
  })
  it('keeps absent balances and time at the cap separate from known zeroes', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          player_id: 'example-1',
          display_name: 'Atlas',
          tokens_used: 17,
          tokens_available: null,
          bombs_available: null,
          time_over_cap_seconds: null
        },
        {
          player_id: 'example-2',
          display_name: 'Vale',
          tokens_used: 10,
          tokens_available: 0,
          bombs_available: 0,
          time_over_cap_seconds: 0
        }
      ],
      error: null
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('/battles?')
          ? Response.json([])
          : new Response(null, { status: 503 })
      )
    )
    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'example',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.availabilityUnavailable).toBe(true)
    const unknown = result.current.players.find((p) => p.userId === 'example-1')
    expect(unknown?.tokensAvailable).toBeUndefined()
    expect(unknown?.bombsAvailable).toBeUndefined()
    expect(unknown?.burnedTokensUsage).toBeNull()
    expect(unknown?.overcappedTokens).toBeUndefined()
    expect(
      result.current.players.find((p) => p.userId === 'example-2')
    ).toMatchObject({
      tokensAvailable: 0,
      bombsAvailable: 0,
      overcappedTokens: 0
    })
  })
  it('refreshes availability once without reloading the six-season report', async () => {
    let ready = 1
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('/battles?')
          ? Response.json([])
          : Response.json({
              players: [
                {
                  display_name: 'Leader',
                  tokens_available: ready,
                  data_source: 'live'
                }
              ]
            })
      )
    )
    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'example',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )
    await waitFor(() =>
      expect(result.current.players[0]?.tokensAvailable).toBe(1)
    )
    ready = 3
    await act(async () => {
      await result.current.refreshAvailability()
    })
    await waitFor(() =>
      expect(result.current.players[0]?.tokensAvailable).toBe(3)
    )
    expect(result.current.availabilityRows[0]?.tokens_available).toBe(3)
    expect(result.current.totalStats.totalTokens).toBe(21)
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(rpcMock).toHaveBeenCalledTimes(1)
  })
  it('reports a read failure when all sources fail instead of a clean empty season', async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error('failed') })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 503 }))
    )
    const { result } = renderHook(
      () =>
        useTokenUsageData({
          guildCode: 'example',
          season: '103',
          selectedRarities: []
        }),
      { wrapper }
    )
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.players).toEqual([])
  })
})
