import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import type { UserDataContext } from '@/app/lib/utils/data-access'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { createComponentLogger } from '@/app/lib/logging/client'
import {
  buildLeaderAnalyticsModel,
  isNonEmptyString,
  type LeaderApiCoverageRow,
  type LeaderBattleRow
} from './leader-analytics-model'

const logger = createComponentLogger('leaderboards.cluster-report')
type Scope = Pick<UserDataContext, 'accessLevel' | 'guildCode' | 'clusterCode'>

// A full season can exceed a server page. Order ties by row ID and reject
// a changed count rather than reporting a partial season.
export async function readSeasonHits(
  db: TypedSupabaseClient,
  scope: Scope,
  season: string,
  signal?: AbortSignal
) {
  const filter =
    scope.accessLevel === 'cluster'
      ? scope.clusterCode
      : scope.accessLevel === 'guild'
        ? scope.guildCode
        : null
  if (!filter) throw new Error('Membership required')
  const column = scope.accessLevel === 'cluster' ? 'cluster_code' : 'Guild'
  return completeRows<LeaderBattleRow & { id: number }>(
    (from, to) => {
      const page = db
        .from('EOT_GR_data')
        .select(
          'id, displayName, userId, damageDealt, damageType, tier, set, timestamp, Name, Season, Guild, rarity, loopIndex, remainingHp, completedOn',
          { count: 'exact' }
        )
        .eq('Season', season)
        .eq(column, filter)
        .order('startedOn', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
      return signal ? page.abortSignal(signal) : page
    },
    (row) => row.id
  )
}

export async function loadClusterReport(
  db: TypedSupabaseClient,
  context: Scope,
  season: string,
  signal: AbortSignal
) {
  const battles = await readSeasonHits(db, context, season, signal)
  signal.throwIfAborted()
  const guilds = [
    ...new Set(battles.map((hit) => hit.Guild).filter(isNonEmptyString))
  ]
  const args = {
    p_access_level: context.accessLevel,
    p_cluster_code: context.clusterCode ?? undefined,
    p_guild_code: context.guildCode ?? undefined
  }
  const [configs, profiles, coverage, veterans] = await Promise.all([
    db.rpc('get_leader_analytics_guilds', args),
    db.rpc('get_leader_analytics_player_mappings', args),
    context.accessLevel === 'cluster' && context.clusterCode
      ? db.rpc('get_cluster_api_key_coverage', {
          p_cluster_code: context.clusterCode
        })
      : context.accessLevel === 'guild' && context.guildCode
        ? db.rpc('get_guild_api_key_coverage', {
            p_guild_code: context.guildCode
          })
        : Promise.resolve({ data: [], error: null }),
    guilds.length
      ? db.rpc('get_veteran_counts_by_guild', {
          p_guild_codes: guilds,
          p_season_count: 5
        })
      : Promise.resolve({ data: [], error: null })
  ])
  signal.throwIfAborted()
  if (configs.error) throw configs.error
  const missing: string[] = []
  for (const [name, result] of [
    ['claimed profiles', profiles],
    ['API coverage', coverage],
    ['veterans', veterans]
  ] as const) {
    if (result.error) {
      logger.error({ err: result.error }, 'Could not load ' + name)
      missing.push(name)
    }
  }
  const veteranCountByGuild = new Map(
    (veterans.data ?? []).map(
      (row) => [row.guild_code, row.veteran_count] as const
    )
  )
  const model = buildLeaderAnalyticsModel({
    battles,
    guildConfigs: configs.data ?? [],
    playerMappings: profiles.data ?? [],
    apiCoverage: (coverage.data as LeaderApiCoverageRow[] | null) ?? [],
    veteranCountByGuild
  })
  return { ...model, missing }
}

export type ClusterReport = Awaited<ReturnType<typeof loadClusterReport>>
