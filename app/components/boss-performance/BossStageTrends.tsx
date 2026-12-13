'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Panel } from '@tacticus/ui-kit'
import { StageAnalysis } from '@/app/components/dashboard/BossPerformanceTrends'
import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
import { BossLapTrendCard } from './BossLapTrendCard'
import { BossDamageDistributions } from './BossDamageDistributions'
import { useBossPerformanceOverview } from './hooks/useBossPerformanceData'
import { makeStageReport, matchesSummary } from './report-laps'
import { readStageHits } from './read-stage-hits'

export default function BossStageTrends({
  rankings,
  battles
}: {
  battles: (lap: number) => void
  rankings: (prime?: string) => void
}) {
  const {
    selectedGuild,
    selectedSeason,
    level,
    clusterCode,
    rarity,
    set,
    displayBossName,
    topStats,
    lapTrends,
    seasonLoops,
    retry,
    refreshing
  } = useBossPerformanceOverview()
  const { data, isFetching, isError, isPending, refetch } = useQuery({
    queryKey: [
      'boss-stage-hits',
      selectedGuild,
      selectedSeason,
      level,
      clusterCode
    ],
    queryFn: () =>
      readStageHits({
        selectedGuild,
        selectedSeason,
        rarity,
        set,
        clusterCode
      }),
    staleTime: 120000,
    retry: 1
  })
  const report = useMemo(
    () =>
      data
        ? makeStageReport(
            data,
            { level, rarity, set, bossName: displayBossName },
            lapNumbering(seasonLoops)
          )
        : null,
    [data, level, rarity, set, displayBossName, seasonLoops]
  )
  const busy = isFetching || refreshing
  const ready =
    !isError && report && matchesSummary(report, lapTrends, topStats)
  return (
    <>
      {isPending ? (
        <Panel as="div">
          <p role="status" className="text-sm text-secondary-wh40k">
            Loading laps for {level}…
          </p>
        </Panel>
      ) : !ready || !report ? (
        <Panel title="Lap details" as="div">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-secondary-wh40k">
            <p role="status">
              {isError
                ? 'Couldn’t load this stage’s battles.'
                : 'The battles and the summary don’t match. Refresh to compare the latest results.'}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              disabled={busy}
              onClick={() => {
                retry()
                void refetch()
              }}
            >
              {busy ? 'Refreshing…' : 'Refresh lap details'}
            </Button>
          </div>
        </Panel>
      ) : (
        <BossLapTrendCard laps={report.laps} battles={battles} />
      )}
      <BossDamageDistributions rankings={rankings} />
      {ready && report && report.metrics.length > 0 && (
        <StageAnalysis stage={report} level={level} name={displayBossName} />
      )}
    </>
  )
}
