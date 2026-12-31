import { describe, expect, it } from 'vitest'
import {
  buildPooledTokenRatioMapsFromStats,
  buildTokenRatioMapsFromStats,
  computeRatio,
  extractTokensSpent
} from '@tacticus/app-core/token-weighting'
import type { SeasonTokenStats } from '@tacticus/app-core/tokens.types'

const GUILD_STATS: SeasonTokenStats = {
  context: 'guild',
  guild_code: 'ABCD',
  season: 70,
  players: [
    {
      player_id: 'p-a',
      display_name: 'Alpha',
      tokens_spent: 18,
      tokens_possible: 18
    },
    {
      player_id: 'p-b',
      display_name: 'Bravo',
      tokens_spent: 9,
      tokens_possible: 18
    },
    {
      player_id: 'p-c',
      display_name: 'Charlie',
      tokens_possible: 8,
      ratio_spent: 0.25
    }
  ]
}

describe('buildTokenRatioMapsFromStats', () => {
  it('builds max and average maps including a ratio_spent-only fallback row', () => {
    const { max, average } = buildTokenRatioMapsFromStats(
      [GUILD_STATS],
      ['guild']
    )

    expect(max.get('p-a')).toBe(1)
    expect(max.get('p-b')).toBe(0.5)
    expect(max.get('p-c')).toBe(0)
    expect(max.get('alpha')).toBe(1)
    expect(max.get('charlie')).toBe(0)

    const averageSpent = 29 / 3
    expect(average.get('p-a')).toBe(1) // 18/avg > 1 => clamped to 1
    expect(average.get('p-b')).toBeCloseTo(9 / averageSpent, 10)
    expect(average.get('p-c')).toBeCloseTo(2 / averageSpent, 10)
  })

  it('reconstructs the fallback spent value as ratio_spent * tokens_possible', () => {
    expect(extractTokensSpent({ ratio_spent: 0.25, tokens_possible: 8 })).toBe(
      2
    )
    expect(
      extractTokensSpent({
        tokens_spent: 5,
        ratio_spent: 0.25,
        tokens_possible: 8
      })
    ).toBe(5)
    expect(extractTokensSpent({ ratio_spent: 1.5, tokens_possible: 10 })).toBe(
      10
    )
    expect(extractTokensSpent({ tokens_possible: 8 })).toBe(0)
    expect(extractTokensSpent(undefined)).toBe(0)
  })

  it('computeRatio reconstructs ratio = spent / possible and guards bad inputs', () => {
    expect(computeRatio(9, 18)).toBe(0.5)
    expect(computeRatio(18, 18)).toBe(1)
    expect(computeRatio(40, 18)).toBe(1)
    expect(computeRatio(5, 0)).toBe(0)
    expect(computeRatio(5, null)).toBe(0)
    expect(computeRatio(null, 18)).toBe(0)
  })

  it('drops rows whose context is not in the allowed set', () => {
    const clusterStats: SeasonTokenStats = {
      context: 'cluster',
      guild_code: 'ABCD',
      cluster_code: 'CL-1',
      season: 70,
      players: [
        {
          player_id: 'cluster-only',
          display_name: 'Zeta',
          tokens_spent: 10,
          tokens_possible: 10
        }
      ]
    }

    const { max, average } = buildTokenRatioMapsFromStats(
      [clusterStats, GUILD_STATS],
      ['guild']
    )

    expect(max.has('cluster-only')).toBe(false)
    expect(max.has('zeta')).toBe(false)
    expect(max.get('p-a')).toBe(1)
    expect(average.has('cluster-only')).toBe(false)
    expect(average.has('zeta')).toBe(false)

    const allowBoth = buildTokenRatioMapsFromStats(
      [clusterStats, GUILD_STATS],
      ['guild', 'cluster']
    )
    expect(allowBoth.max.get('cluster-only')).toBe(1)
  })
})

describe('buildPooledTokenRatioMapsFromStats', () => {
  const season = (
    seasonNumber: number,
    players: SeasonTokenStats['players'],
    context: SeasonTokenStats['context'] = 'guild'
  ): SeasonTokenStats => ({
    context,
    guild_code: 'ABCD',
    season: seasonNumber,
    players
  })

  it('matches the single-season maps when given one season', () => {
    const pooled = buildPooledTokenRatioMapsFromStats([GUILD_STATS], 'guild')
    const single = buildTokenRatioMapsFromStats([GUILD_STATS], ['guild'])

    expect([...pooled.max.entries()].sort()).toEqual(
      [...single.max.entries()].sort()
    )
    for (const [key, value] of single.average) {
      expect(pooled.average.get(key)).toBeCloseTo(value, 10)
    }
    expect(pooled.average.size).toBe(single.average.size)
  })

  it('pools tokens across seasons as one long season', () => {
    const stats = [
      season(70, [
        {
          player_id: 'p-a',
          display_name: 'Alpha',
          tokens_spent: 18,
          tokens_possible: 18
        },
        {
          player_id: 'p-b',
          display_name: 'Bravo',
          tokens_spent: 6,
          tokens_possible: 18
        }
      ]),
      season(71, [
        {
          player_id: 'p-a',
          display_name: 'Alpha',
          tokens_spent: 4,
          tokens_possible: 20
        },
        {
          player_id: 'p-b',
          display_name: 'Bravo',
          tokens_spent: 20,
          tokens_possible: 20
        }
      ])
    ]

    const { max, average } = buildPooledTokenRatioMapsFromStats(stats, 'guild')

    // max = sum(spent) / sum(possible), not the mean of per-season ratios.
    expect(max.get('p-a')).toBeCloseTo(22 / 38, 10)
    expect(max.get('p-b')).toBeCloseTo(26 / 38, 10)
    expect(max.get('alpha')).toBeCloseTo(22 / 38, 10)

    // average = sum(spent) / sum(that season's average spent): 12 + 12.
    expect(average.get('p-a')).toBeCloseTo(22 / 24, 10)
    expect(average.get('p-b')).toBe(1) // 26 / 24 clamps to 1
  })

  it('counts a season only for players with a row in it', () => {
    const stats = [
      season(70, [
        {
          player_id: 'p-a',
          display_name: 'Alpha',
          tokens_spent: 10,
          tokens_possible: 20
        }
      ]),
      season(71, [
        {
          player_id: 'p-a',
          display_name: 'Alpha',
          tokens_spent: 20,
          tokens_possible: 20
        },
        {
          player_id: 'p-new',
          display_name: 'Newcomer',
          tokens_spent: 15,
          tokens_possible: 20
        }
      ])
    ]

    const { max } = buildPooledTokenRatioMapsFromStats(stats, 'guild')

    // The newcomer's absent season does not add 20 possible tokens.
    expect(max.get('p-new')).toBeCloseTo(15 / 20, 10)
    expect(max.get('p-a')).toBeCloseTo(30 / 40, 10)
  })

  it('pools only the requested context', () => {
    const stats = [
      season(70, [
        {
          player_id: 'p-a',
          display_name: 'Alpha',
          tokens_spent: 10,
          tokens_possible: 20
        }
      ]),
      season(
        70,
        [
          {
            player_id: 'p-a',
            display_name: 'Alpha',
            tokens_spent: 10,
            tokens_possible: 40
          }
        ],
        'cluster'
      )
    ]

    expect(
      buildPooledTokenRatioMapsFromStats(stats, 'guild').max.get('p-a')
    ).toBe(0.5)
    expect(
      buildPooledTokenRatioMapsFromStats(stats, 'cluster').max.get('p-a')
    ).toBe(0.25)
  })
})
