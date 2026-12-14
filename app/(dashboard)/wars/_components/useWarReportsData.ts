'use client'

import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { buildActiveWarVisibilityFilter } from '@/app/lib/war/active-wars'
import type { WarMatch } from './war-reports-model'

const MATCH_COLUMNS =
  'id, war_id, opponent_guild_code, opponent_guild_name, opponent_is_unknown, war_status, guild_score, opponent_score, war_result, war_start_date, war_end_date, war_season, battlefield_level, raw_loki_data'

async function loadMatches(
  guildCode: string,
  status: 'active' | 'completed',
  signal: AbortSignal
): Promise<WarMatch[]> {
  const db = dbClient()
  const visibility = buildActiveWarVisibilityFilter()
  return completeRows(
    (from, to) => {
      const query = db
        .from('guild_war_matches')
        .select(MATCH_COLUMNS, { count: 'exact' })
        .eq('guild_code', guildCode)
        .eq('war_status', status)
      if (status === 'active') query.or(visibility)
      return query
        .order(status === 'active' ? 'war_start_date' : 'war_end_date', {
          ascending: false,
          nullsFirst: false
        })
        .order('war_id', { ascending: false })
        .range(from, to)
        .abortSignal(signal)
    },
    (row) => row.war_id
  )
}

// Keep a partial report usable if one request fails. The record, archive and
// filters all share the same completed matches, including short server pages.
function useMatches(guildCode: string, status: 'active' | 'completed') {
  return useQuery({
    queryKey: ['warDashboard', guildCode, status],
    queryFn: ({ signal }) => loadMatches(guildCode, status, signal),
    enabled: !!guildCode,
    staleTime: 120_000,
    gcTime: 300_000
  })
}

export function useWarReportsData(guildCode: string) {
  return {
    current: useMatches(guildCode, 'active'),
    history: useMatches(guildCode, 'completed')
  }
}
