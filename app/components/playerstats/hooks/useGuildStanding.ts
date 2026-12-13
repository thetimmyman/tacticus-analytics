import { useQuery } from '@tanstack/react-query'
import { getGuildPlayerScoresBatchRPC } from '@/app/lib/calculations/experimental/player-season-rankings'
import { dbClient } from '@/app/lib/db/client'

/** Compare one signed battle percentage with a guild's recorded season scores. */
export function useGuildStanding({
  guildCode,
  season,
  playerId,
  percentage
}: {
  guildCode: string
  season: string
  playerId?: string | null
  percentage: number | null
}) {
  const scores = useQuery({
    queryKey: ['guild-season-scores', guildCode, season],
    queryFn: () =>
      getGuildPlayerScoresBatchRPC(dbClient(), {
        guild_code: guildCode,
        seasons: [season]
      }),
    enabled: !!guildCode && !!season && percentage != null,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000
  })

  // Keep the cache per guild. Exclude the subject after fetching so that
  // looking up a second visitor reuses all of the original season scores.
  const peers =
    !scores.isError && percentage != null
      ? scores.data?.filter(
          (row) =>
            row.season === season &&
            row.user_id &&
            row.user_id !== playerId &&
            Number.isFinite(row.weighted_vs_guild)
        )
      : undefined
  // Equal scores tie. Allow for floating-point noise in the computed ratio
  // without rounding percentages to the precision used by the card.
  const rank =
    peers?.length && percentage != null
      ? 1 +
        peers.filter((row) => row.weighted_vs_guild > percentage + 1e-9).length
      : undefined
  return {
    rank,
    total: peers?.length,
    loading: scores.isFetching,
    retry: scores.isError && !scores.isFetching ? scores.refetch : undefined
  }
}
