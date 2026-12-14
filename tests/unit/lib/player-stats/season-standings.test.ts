import { it, expect } from 'vitest'
import type { PlayerStats } from '@/app/components/playerstats/types'
import {
  playerPlacements,
  clusterSeasonReport
} from '@/app/components/playerstats/season-standings'

it('keeps guild rankings bound to the guild that supplied them', () => {
  const entry = {
    guild: 'First',
    clusterRank: 13,
    totalPlayersInCluster: 70,
    guildRank: 5,
    totalPlayersInGuild: 13,
    vsGuild: 11,
    vsCluster: 7
  }
  const read = {
    guild_rank: 1,
    total_players_in_guild: 15,
    cluster_rank: 21,
    total_players_in_cluster: 70
  }
  const actual = playerPlacements(entry, 'Second', read)
  expect(actual.summary).toMatchObject({
    guildRanking: 1,
    totalPlayersInGuild: 15,
    clusterRanking: 21
  })
  expect(actual.season).toMatchObject({
    guildRank: 5,
    totalPlayersInGuild: 13,
    clusterRank: 13
  })
  expect(playerPlacements(entry, 'Second', null).summary).toMatchObject({
    guildRanking: 0,
    clusterRanking: 0
  })
  expect(
    playerPlacements(entry, 'Second', { ...read, cluster_rank: 0 }).summary
      .clusterRanking
  ).toBe(0)
  expect(playerPlacements(entry, 'First', read).season?.guildRank).toBe(1)
  expect(playerPlacements(undefined, 'First', read).season).toBeUndefined()
})

it('uses all guilds only for cluster targets and keeps the season score on its guild', () => {
  const history = {
    guild: 'One',
    spansGuilds: true,
    vsGuild: -10,
    vsCluster: 6,
    hasClusterComparison: true,
    bossDetails: [
      {
        bossName: 'test',
        vsCluster: 0,
        hasClusterComparison: true,
        vsGuild: -9,
        battles: 2
      }
    ]
  }
  const row = {
    historicalPerformance: { '12': history },
    vsGuildAvg: 4,
    vsClusterAvg: -3,
    primeStats: { test: { damage: 160, vsClusterAvg: -17, vsGuildAvg: 8 } },
    bossStats: {}
  } as unknown as PlayerStats
  expect(clusterSeasonReport(row, '12')).toMatchObject({
    vsGuildAvg: 4,
    vsClusterAvg: -3,
    primeStats: { test: { damage: 160, vsGuildAvg: 8, vsClusterAvg: 0 } }
  })
  expect(row.primeStats.test?.vsClusterAvg).toBe(-17)
  expect(clusterSeasonReport(row, '11')).toBe(row)
})

it('updates a ranked season with its live percentage only on the corresponding guild', () => {
  const history = {
    guild: 'Alpha',
    vsGuild: 4,
    vsCluster: 19,
    hasClusterComparison: false
  }
  const standing = {
    cluster_rank: 8,
    total_players_in_cluster: 40,
    vs_cluster_pct: 0
  }
  expect(playerPlacements(history, 'Alpha', standing).season).toMatchObject({
    vsCluster: 0,
    hasClusterComparison: true,
    clusterRank: 8
  })
  expect(playerPlacements(history, 'Beta', standing).season).toEqual(history)
})
