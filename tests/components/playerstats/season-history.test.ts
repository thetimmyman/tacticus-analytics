import { describe, it, expect } from 'vitest'
import {
  recordedSeasons,
  seasonChartData,
  seasonTimeline
} from '@/app/components/playerstats/season-history'

describe('recorded player history', () => {
  it('omits leading placeholders and keeps exact parity separate from unavailable comparisons', () => {
    const rows = recordedSeasons({
      historicalTokens: { '25': 10, '24': 0, '23': 8 },
      historicalPerformance: {
        '25': {
          vsGuild: 0,
          vsCluster: 0,
          hasGuildComparison: true,
          hasClusterComparison: false
        },
        '24': {
          vsGuild: 0,
          vsCluster: 0,
          hasGuildComparison: false,
          hasClusterComparison: false
        },
        '23': {
          vsGuild: 0,
          vsCluster: 0,
          hasGuildComparison: false,
          hasClusterComparison: true
        }
      },
      historicalTotalDamage: { '25': 1000 },
      historicalReliability: { '25': 0 }
    })
    expect(rows.map((row) => row.season)).toEqual(['S25', 'S23'])
    const { points, guild, cluster, damage, reliability } =
      seasonChartData(rows)
    expect(points).toMatchObject([
      {
        season: 'S23',
        avgDamagePerToken: null,
        vsCluster: 0,
        vsGuild: null,
        reliability: null
      },
      {
        season: 'S24',
        avgDamagePerToken: null,
        vsGuild: null,
        vsCluster: null,
        tokens: null
      },
      {
        season: 'S25',
        avgDamagePerToken: 1000,
        vsGuild: 0,
        vsCluster: null,
        reliability: 0
      }
    ])
    expect([guild, cluster, damage, reliability]).toEqual([
      null,
      null,
      null,
      null
    ])
  })
  it('gives season gaps numeric spacing without allocating each missing season', () => {
    expect(seasonTimeline([{ season: 'S2' }, { season: 'S1200' }])).toEqual([
      { season: 'S2', period: 2, row: { season: 'S2' } },
      { season: 'S3', period: 3, row: undefined },
      { season: 'S1200', period: 1200, row: { season: 'S1200' } }
    ])
  })
})
