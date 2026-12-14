import type { SupabaseClient } from '@supabase/supabase-js'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger(
  'lib.player-stats.build-historical-queries'
)
import type {
  HistoricalDataRow,
  GuildHistoryRows,
  GuildAvgRpcRow,
  GuildScoreRpcRow
} from './types'

export interface BulkQueryResult {
  playerData: HistoricalDataRow[]
  guildAvgRpcData: GuildAvgRpcRow[]
  guildPlayerScoresData: GuildScoreRpcRow[]
  clusterAvgData: Array<{
    Season: string
    boss_name: string
    encounterId: number
    rarity: string
    set: number
    cluster_avg: number
    battle_count: number
  }>
  playerTokenData: HistoricalDataRow[]
  transferHistory: GuildHistoryRows[]
}

export async function executeBulkQueries(
  supabase: SupabaseClient,
  resolvedPlayerId: string | null,
  guildCode: string,
  guildCodes: string[],
  seasons: string[],
  playerClusterCode: string | null
): Promise<BulkQueryResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buildPlayerQuery = (baseQuery: any): any => {
    if (resolvedPlayerId) {
      if (process.env.NODE_ENV === 'development') {
        logger.debug(
          { seasonsRequested: seasons.length },
          'Using stable identity query for historical data'
        )
      }
      return baseQuery.eq('userId', resolvedPlayerId)
    }

    if (process.env.NODE_ENV === 'development') {
      logger.debug(
        { seasonsRequested: seasons.length },
        'Stable identity unavailable; skipping historical player query'
      )
    }

    return baseQuery.eq('userId', '__unresolvable__')
  }

  const [
    playerDataResult,
    guildAvgRpcResult,
    clusterAvgResult,
    playerTokenResult,
    guildPlayerScoresResult
  ] = await Promise.all([
    buildPlayerQuery(
      supabase
        .from('EOT_GR_data')
        .select(
          'Season, displayName, Name, damageDealt, remainingHp, maxHp, Guild, set, tier, rarity, encounterId, userId, damageType'
        )
    )
      .in('Guild', guildCodes)
      .in('Season', seasons)
      .eq('damageType', 'Battle')
      .in('rarity', ['Legendary', 'Mythic'])
      .gt('damageDealt', 0)
      .order('startedOn', { ascending: false }),
    supabase.rpc('get_guild_boss_averages_batch', {
      p_guild_code: guildCode,
      p_seasons: seasons
    }),
    playerClusterCode
      ? supabase
          .from('mv_cluster_boss_averages')
          .select(
            'Season, boss_name, encounterId, rarity, set, cluster_avg, battle_count'
          )
          .eq('cluster_code', playerClusterCode)
          .in('Season', seasons)
      : Promise.resolve({ data: [] }),
    buildPlayerQuery(
      supabase
        .from('EOT_GR_data')
        .select('Season, damageDealt, remainingHp, maxHp, damageType, userId')
    )
      .in('Guild', guildCodes)
      .in('Season', seasons)
      .eq('damageType', 'Battle')
      .order('startedOn', { ascending: false }),
    supabase.rpc('get_guild_player_scores_batch', {
      p_guild_code: guildCode,
      p_seasons: seasons
    })
  ])

  // Optional benchmarks can be missing. Without the player's battles we
  // cannot tell a season with no activity from an interrupted read.
  if (playerDataResult.error || playerTokenResult.error)
    throw new Error('Could not read player battles')
  const playerData: HistoricalDataRow[] = playerDataResult.data || []

  const guildAvgRpcData: GuildAvgRpcRow[] = guildAvgRpcResult.data || []
  if (guildAvgRpcResult.error) {
    logger.warn(
      { data: guildAvgRpcResult.error },
      'Guild boss averages batch RPC error (continuing with empty data):'
    )
  }

  const guildPlayerScoresData: GuildScoreRpcRow[] =
    guildPlayerScoresResult.data || []
  if (guildPlayerScoresResult.error) {
    logger.warn(
      { data: guildPlayerScoresResult.error },
      'Guild player scores batch RPC error:'
    )
  }

  // Neither batch result includes its guild. Keep both with their query scope.
  const seasonsByGuild = new Map<string, Set<string>>()
  for (const { Guild, Season } of playerData) {
    const code = Guild?.trim()
    if (!Season || !code || code === guildCode) continue
    if (!seasonsByGuild.has(code)) seasonsByGuild.set(code, new Set())
    seasonsByGuild.get(code)?.add(Season)
  }
  const transferHistory = await Promise.all(
    [...seasonsByGuild].map(
      async ([code, played]): Promise<GuildHistoryRows> => {
        const args = {
          p_guild_code: code,
          p_seasons: seasons.filter((s) => played.has(s))
        }
        const [avgResult, scoresResult] = await Promise.all([
          supabase.rpc('get_guild_boss_averages_batch', args),
          supabase.rpc('get_guild_player_scores_batch', args)
        ])
        return {
          guildCode: code,
          guildAvgRpcData: avgResult.data ?? [],
          guildPlayerScoresData: scoresResult.data ?? []
        }
      }
    )
  )

  const clusterAvgData =
    playerClusterCode && clusterAvgResult && 'data' in clusterAvgResult
      ? clusterAvgResult.data || []
      : []

  const playerTokenData: HistoricalDataRow[] = playerTokenResult.data || []

  return {
    playerData,
    guildAvgRpcData,
    guildPlayerScoresData,
    clusterAvgData,
    playerTokenData,
    transferHistory
  }
}
