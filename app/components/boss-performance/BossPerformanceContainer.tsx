'use client'

import { memo } from 'react'
import { BossEasterEgg } from '@/app/components/ui/BossEasterEgg'
import {
  MechanicusEmptyState as EmptyState,
  TableSkeleton
} from '@tacticus/ui-kit/loading'
import BossBattleLog from '@/app/components/BossBattleLog'
import { BossPerformanceTrends } from '@/app/components/dashboard/BossPerformanceTrends'
import { BossPerformanceCalculationsFAQ } from '@/app/components/boss-performance/BossPerformanceCalculationsFAQ'
import { BossPlaybookSection } from '@/app/components/boss-performance/BossPlaybookSection'
import { BossPerformanceHeader } from '@/app/components/boss-performance/BossPerformanceHeader'
import { BossStatsHighlights } from '@/app/components/boss-performance/BossStatsHighlights'
import { BossRankingsPanel } from '@/app/components/boss-performance/BossRankingsPanel'
import { BossLevelHeatmap } from '@/app/components/boss-performance/BossLevelHeatmap'
import { BossLapTrendCard } from '@/app/components/boss-performance/BossLapTrendCard'
import { BossPrimePerformanceGrid } from '@/app/components/boss-performance/BossPrimePerformanceGrid'
import { BossDamageDistributions } from '@/app/components/boss-performance/BossDamageDistributions'
import {
  BossPerformanceDataProvider,
  useBossPerformanceOverview
} from '@/app/components/boss-performance/hooks/useBossPerformanceData'
import type { BossPerformanceParams } from '@/app/components/boss-performance/types'

function BossPerformanceContainer(props: BossPerformanceParams) {
  return (
    <BossPerformanceDataProvider {...props}>
      <BossPerformanceContent
        selectedGuild={props.selectedGuild}
        selectedSeason={props.selectedSeason}
        level={props.level}
      />
    </BossPerformanceDataProvider>
  )
}

function BossPerformanceContent({
  selectedGuild,
  selectedSeason,
  level
}: BossPerformanceParams) {
  const { loading, bossName, displayBossName, playerBossStats, error } =
    useBossPerformanceOverview()

  if (loading && playerBossStats.length === 0) {
    return (
      <div className="min-h-screen bg-wh40k flex items-center justify-center">
        <div className="card-wh40k p-8 w-full max-w-4xl">
          <TableSkeleton rows={4} columns={5} />
          <p className="mt-4 text-center text-primary-wh40k font-semibold">
            Analyzing Level {level} Battle Data...
          </p>
          <div className="mt-2 text-center text-secondary-wh40k text-sm">
            Communing with Machine Spirits...
          </div>
        </div>
      </div>
    )
  }

  return (
    <BossEasterEgg bossName={displayBossName}>
      <div className="space-y-6">
        <BossPerformanceHeader />

        {error && (
          <EmptyState
            title="Unable to load boss analytics"
            description={error}
            action={
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-sm border border-(--card-border) bg-(--card-bg) px-4 py-2 text-sm font-medium text-primary-wh40k transition hover:bg-(--bg-tertiary)"
              >
                Retry fetch
              </button>
            }
          />
        )}

        <BossPlaybookSection displayBossName={displayBossName} />

        <BossStatsHighlights />

        <BossRankingsPanel />

        <BossLevelHeatmap />

        <BossLapTrendCard />

        <BossPrimePerformanceGrid />

        <BossPerformanceTrends
          selectedGuild={selectedGuild}
          selectedSeason={selectedSeason}
          bossFilter={bossName}
          levelFilter={level}
          className="mb-6"
        />

        <BossDamageDistributions />

        <BossBattleLog
          selectedGuild={selectedGuild}
          selectedSeason={selectedSeason}
          level={level}
          bossName={bossName}
        />

        <div className="card-wh40k p-6">
          <BossPerformanceCalculationsFAQ />
        </div>
      </div>
    </BossEasterEgg>
  )
}

export default memo(BossPerformanceContainer)
