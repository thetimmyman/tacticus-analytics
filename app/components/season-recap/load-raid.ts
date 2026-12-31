import { MIN_RECAP_BATTLES } from './recap-scores'
import { RARITY_HIERARCHY } from '@tacticus/app-core/rarity-utils'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { raidReport } from './raid'

// A season can exceed the default row limit. Require a stable, complete set
// before sharing. A late battle during paging should cause a fresh read.
async function seasonLog(
  db: TypedSupabaseClient,
  guild: string,
  season: string,
  signal?: AbortSignal
) {
  return completeRows(
    (from, to) => {
      const query = db
        .from('EOT_GR_data')
        .select(
          'id,userId,displayName,damageType,damageDealt,rarity,set,encounterId,Name,loopIndex,remainingHp,maxHp,startedOn,completedOn,heroDetails',
          { count: 'exact' }
        )
        .eq('Guild', guild)
        .eq('Season', season)
        .in('damageType', ['Battle', 'Bomb'])
        .order('completedOn', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .range(from, to)
      return signal ? query.abortSignal(signal) : query
    },
    (row) => row.id
  )
}

export async function fetchRaid(
  db: TypedSupabaseClient,
  guild: string,
  season: string,
  levels: readonly string[],
  signal?: AbortSignal,
  warmSolver?: () => Promise<boolean>
) {
  // Preserve unscored comparisons as null instead of displaying them as parity.
  const scores = db.rpc('get_player_performance_summary', {
    p_guild_code: guild,
    p_season: season,
    p_rarities: RARITY_HIERARCHY
  })
  const [hits, { data, error }] = await Promise.all([
    seasonLog(db, guild, season, signal),
    signal ? scores.abortSignal(signal) : scores
  ])
  if (error) throw error
  if (
    warmSolver &&
    hits.length >= MIN_RECAP_BATTLES &&
    hits.filter((h) => h.damageType === 'Battle').length >= MIN_RECAP_BATTLES
  ) {
    await warmSolver().catch(() => false)
  }
  return raidReport(
    hits,
    levels,
    (data ?? []).map((row) => ({
      playerId: row.user_id,
      total_battles: row.total_battles,
      avg_vs_guild: row.avg_vs_guild
    }))
  )
}
