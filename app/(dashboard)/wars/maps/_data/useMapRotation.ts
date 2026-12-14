'use client'

import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import { useActiveWar } from '../../_hooks/useWarZoneData'
import { matchSeasonIds } from './guild-war-map'

export function useMapRotation(guildCode: string) {
  const active = useActiveWar(guildCode)
  const current = active.data?.war_id
  const zones = useQuery({
    queryKey: ['war-map-layouts', guildCode, current ?? null],
    enabled: !!guildCode && active.data !== undefined && !active.error,
    queryFn: async () => {
      const db = dbClient()
      let id = current
      if (!id) {
        const { data, error } = await db
          .from('guild_war_matches')
          .select('war_id')
          .eq('guild_code', guildCode)
          .eq('war_status', 'completed')
          .order('war_end_date', { ascending: false, nullsFirst: false })
          .order('war_id', { ascending: false })
          .limit(1)
        if (error) throw error
        id = data?.[0]?.war_id
      }
      if (!id) return []
      const { data, error } = await db
        .from('guild_war_zones')
        .select('zone_type')
        .eq('guild_code', guildCode)
        .eq('war_id', id)
      if (error) throw error
      return matchSeasonIds(
        (data ?? []).flatMap((z) => (z.zone_type ? [z.zone_type] : []))
      )
    },
    staleTime: 5 * 60_000,
    retry: false
  })
  return {
    current,
    matches: zones.data ?? [],
    loading: active.isLoading || zones.isLoading,
    failed: Boolean(active.error || zones.error),
    retry: () => {
      if (active.error) void active.refetch()
      else void zones.refetch()
    },
    busy: active.isFetching || zones.isFetching
  }
}
