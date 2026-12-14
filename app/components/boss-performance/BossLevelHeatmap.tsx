'use client'

import { Button } from '@tacticus/ui-kit'
import { useQuery } from '@tanstack/react-query'
import PerformanceHeatmapClient from '@/app/components/performance/PerformanceHeatmapClient'
import { useBossPerformanceContext } from '@/app/components/boss-performance/hooks/useBossPerformanceData'
import type { TokenPerformanceData } from '@/app/(dashboard)/guild-management/upcoming-assignments/types'

/** Per-encounter heatmap on /boss (Main, Prime 1, Prime 2) for the selected boss and level. */
export function BossLevelHeatmap() {
  const { selectedGuild, selectedSeason, bossName, level } =
    useBossPerformanceContext()

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [
      'boss-level-token-performance',
      selectedGuild,
      selectedSeason,
      bossName,
      level
    ] as const,
    queryFn: async ({ signal }): Promise<TokenPerformanceData> => {
      const params = new URLSearchParams({
        guild_code: selectedGuild,
        season: selectedSeason,
        boss: bossName,
        level,
        include_per_loop: 'true'
      })
      const res = await fetch(
        `/api/boss/token-performance?${params.toString()}`,
        { signal }
      )
      if (!res.ok) throw new Error('Couldn’t load the target heatmap.')
      return (await res.json()) as TokenPerformanceData
    },
    enabled: !!selectedGuild && !!selectedSeason && !!bossName && !!level,
    retry: 1,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  })

  if (isLoading)
    return (
      <p role="status" className="text-sm text-secondary-wh40k">
        Loading target heatmap…
      </p>
    )
  if (isError || !data || Object.keys(data).length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) py-1.5 text-sm text-secondary-wh40k">
        <span role="status">
          {isError
            ? 'Couldn’t load the target heatmap.'
            : 'No target comparison available for this stage.'}
        </span>
        <Button
          type="button"
          variant="outline"
          disabled={isFetching}
          className="min-h-11 text-sm"
          onClick={() => void refetch()}
        >
          {isFetching ? 'Checking…' : 'Retry heatmap'}
        </Button>
      </div>
    )
  }

  return <PerformanceHeatmapClient tokenPerformance={data} />
}
