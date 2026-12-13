import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import type { GuildAvgRpcRow } from '@/app/lib/player-stats/types'

export function useGuildBossAverages(
  guildCode: string,
  season: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: ['guild-boss-battle-averages', guildCode, season],
    queryFn: async () => {
      // The history benchmark excludes bombs, sweeps and zero damage.
      const { data, error } = await dbClient().rpc(
        'get_guild_boss_averages_batch',
        {
          p_guild_code: guildCode,
          p_seasons: [season]
        }
      )
      if (error) throw error
      const byTarget = new Map<string, GuildAvgRpcRow>()
      for (const entry of data ?? []) {
        if (entry.season === season && entry.avg_damage > 0) {
          byTarget.set(entry.boss_key, entry)
        }
      }
      return byTarget
    },
    enabled: Boolean(guildCode && season) && (options?.enabled ?? true),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000
  })
}
