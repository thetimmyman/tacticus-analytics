import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { completeRows } from '@/app/lib/analytics/complete-rows'

export type WarRange = '6' | '12' | '24' | 'all' | `season:${number}`

/** The most recent six completed wars can straddle two seasons. */
export function warRange<T extends { war_season: number | null }>(
  history: T[],
  range: WarRange
) {
  const seasons = [
    ...new Set(
      history.flatMap((w) => (w.war_season == null ? [] : [w.war_season]))
    )
  ].sort((a, b) => b - a)
  const wars =
    range === 'all'
      ? history
      : range.startsWith('season:')
        ? history.filter(
            (w) => w.war_season !== null && `season:${w.war_season}` === range
          )
        : history.slice(0, Number(range))
  return { seasons, wars }
}

// Read only match metadata for the season picker. A count limit here can
// silently split the oldest selectable season in the middle.
export async function loadWarRange(
  db: TypedSupabaseClient,
  guild: string,
  range: WarRange
) {
  const history = await completeRows(
    (from, to) =>
      db
        .from('guild_war_matches')
        .select(
          'war_id, opponent_guild_name, war_result, guild_score, opponent_score, war_start_date, war_end_date, war_season, battlefield_level',
          { count: 'exact' }
        )
        .eq('guild_code', guild)
        .eq('war_status', 'completed')
        .order('war_end_date', { ascending: false, nullsFirst: false })
        .order('war_id', { ascending: false })
        .range(from, to),
    (row) => row.war_id
  )
  return warRange(history, range)
}

export function loadWarAttempts(
  db: TypedSupabaseClient,
  guild: string,
  ids: string[]
) {
  return completeRows(
    (from, to) =>
      db
        .from('guild_war_battles')
        .select(
          'id, war_id, player_id:attacker_player_id, player_name:attacker_player_name, is_guild_member, zone_id, damage_dealt, score_earned, attempt_result, attempt_status, buffs, raw_loki_data, attacker_units_json, defender_units_json, attacker_units_lost, attempt_end_time',
          { count: 'exact' }
        )
        .eq('guild_code', guild)
        .in('war_id', ids)
        .eq('attempt_status', 'completed')
        .order('id', { ascending: true })
        .range(from, to),
    (row) => row.id
  )
}
