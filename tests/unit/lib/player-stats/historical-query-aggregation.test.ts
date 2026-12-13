import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createChainedMock,
  createSupabaseMock
} from '@/tests/helpers/supabase-mock'
import { executeBulkQueries } from '@/app/lib/player-stats/build-historical-queries'
import { aggregateSeasonPerformance } from '@/app/lib/player-stats/aggregate-season-performance'
import type { HistoricalDataRow } from '@/app/lib/player-stats/types'

vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => ({ debug: vi.fn(), warn: vi.fn() })
}))

function battle(damageDealt: number, remainingHp: number): HistoricalDataRow {
  return {
    Season: '9999',
    Name: 'SyntheticBoss',
    rarity: 'Legendary',
    set: 0,
    Guild: 'SYN001',
    userId: 'synthetic-player-a',
    damageType: 'Battle',
    damageDealt,
    remainingHp,
    maxHp: 1000
  }
}

async function queryAndAggregate(rows: HistoricalDataRow[]) {
  const client = createSupabaseMock(() => {
    let projection: string[] = []
    const chain = createChainedMock(null, null, ['gt'])
    chain.select.mockImplementation((columns: string) => {
      projection = columns.split(',').map((column) => column.trim())
      return chain
    })
    // PostgREST returns only selected columns, even when another column was filtered.
    chain.then = (
      resolve: (result: {
        data: Record<string, unknown>[]
        error: null
      }) => unknown
    ) =>
      resolve({
        data: rows
          .filter(
            (row) => !chain.gt.mock.calls.length || (row.damageDealt ?? 0) > 0
          )
          .map((row) =>
            Object.fromEntries(
              projection.map((column) => [
                column,
                row[column as keyof HistoricalDataRow]
              ])
            )
          ),
        error: null
      })
    return chain
  })
  client.rpc.mockImplementation((name: string) =>
    Promise.resolve({
      data:
        name === 'get_guild_boss_averages_batch'
          ? [
              {
                season: '9999',
                boss_key: ['SyntheticBoss', 'Legendary', '0'].join('_'),
                avg_damage: 100,
                total_damage: 400,
                battle_count: 4
              }
            ]
          : [],
      error: null
    })
  )
  const data = await executeBulkQueries(
    client as unknown as SupabaseClient,
    'synthetic-player-a',
    'SYN001',
    ['SYN001'],
    ['9999'],
    null
  )
  return aggregateSeasonPerformance({
    ...data,
    seasons: ['9999'],
    guildCode: 'SYN001',
    resolvedPlayerId: 'synthetic-player-a'
  })
}

describe('historical query results consumed by season aggregation', () => {
  it('surfaces failed player reads so a report can be retried', async () => {
    const client = createSupabaseMock(() =>
      createChainedMock(null, { message: 'Read failed' }, ['gt'])
    )
    client.rpc.mockResolvedValue({ data: [], error: null })
    await expect(
      executeBulkQueries(
        client as unknown as SupabaseClient,
        'synthetic-player-a',
        'SYN001',
        ['SYN001'],
        ['9999'],
        null
      )
    ).rejects.toThrow('Could not read player battles')
  })

  it('uses a single guild per season for averages, rank and roster size after transfers', async () => {
    const rows = [
      { ...battle(120, 880), Guild: 'SYN002' },
      { ...battle(120, 880), Guild: 'SYN003', Season: '9998' },
      { ...battle(120, 880), Guild: 'SYN003', Season: '9997' }
    ]
    const client = createSupabaseMock(() =>
      createChainedMock(rows, null, ['gt'])
    )
    client.rpc.mockImplementation(
      async (
        method: string,
        {
          p_guild_code: code,
          p_seasons: requested
        }: { p_guild_code: string; p_seasons: string[] }
      ) => {
        const mean = code === 'SYN002' ? 80 : 240
        const seasons = requested.filter(
          (season) => code !== 'SYN003' || season !== '9997'
        )
        if (method === 'get_guild_boss_averages_batch') {
          return {
            data: seasons.map((season) => ({
              season,
              boss_key: ['SyntheticBoss', 'Legendary', '0'].join('_'),
              avg_damage: mean,
              total_damage: mean * 5,
              battle_count: 5
            })),
            error: null
          }
        }
        return {
          data: seasons.flatMap((season) => [
            {
              season,
              user_id: 'synthetic-peer',
              weighted_vs_guild: 50,
              battle_count: 1
            },
            {
              season,
              user_id: 'synthetic-player-a',
              weighted_vs_guild: mean === 80 ? 50 : -50,
              battle_count: 1
            }
          ]),
          error: null
        }
      }
    )
    const seasons = ['9999', '9998', '9997']
    const data = await executeBulkQueries(
      client as unknown as SupabaseClient,
      'synthetic-player-a',
      'SYN001',
      ['SYN001', 'SYN002', 'SYN003'],
      seasons,
      null
    )
    const result = aggregateSeasonPerformance({
      ...data,
      seasons,
      guildCode: 'SYN001',
      resolvedPlayerId: 'synthetic-player-a'
    })
    expect(result.performanceData['9999']).toMatchObject({
      guild: 'SYN002',
      vsGuild: 50,
      guildRank: 1,
      totalPlayersInGuild: 2
    })
    expect(result.performanceData['9998']).toMatchObject({
      guild: 'SYN003',
      vsGuild: -50,
      guildRank: 2,
      totalPlayersInGuild: 2
    })
    expect(result.performanceData['9997']?.hasGuildComparison).toBe(false)
    expect(result.performanceData['9997']?.guildRank).toBeUndefined()
    expect(result.performanceData['9997']?.totalPlayersInGuild).toBeUndefined()
    expect(client.rpc).toHaveBeenCalledWith('get_guild_boss_averages_batch', {
      p_guild_code: 'SYN002',
      p_seasons: ['9999']
    })
    expect(client.rpc).toHaveBeenCalledWith('get_guild_player_scores_batch', {
      p_guild_code: 'SYN003',
      p_seasons: ['9998', '9997']
    })
  })

  it('keeps only qualifying sweeps in the performance numerator after projection', async () => {
    const result = await queryAndAggregate([
      battle(100, 900),
      battle(200, 800),
      battle(175, 0),
      battle(0, 800),
      battle(50, 0)
    ])

    // Non-sweep average is 150: the 175 sweep qualifies, while the 50 sweep does not.
    expect(result.performanceData['9999']?.vsGuild).toBeCloseTo(58.3333333333)
    expect(result.performanceData['9999']?.bossDetails?.[0]?.battles).toBe(3)
    expect(result.historicalTokens['9999']).toBe(5)
    expect(result.historicalTotalDamage['9999']).toBe(105)
  })

  it('retains the ordinary two-battle average', async () => {
    const result = await queryAndAggregate([battle(100, 900), battle(200, 800)])
    expect(result.performanceData['9999']?.vsGuild).toBe(50)
    expect(result.historicalTokens['9999']).toBe(2)
    expect(result.historicalTotalDamage['9999']).toBe(150)
  })
})
