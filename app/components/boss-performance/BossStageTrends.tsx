'use client'

import { BossPerformanceTrends } from '@/app/components/dashboard/BossPerformanceTrends'
import { BossLapTrendCard } from './BossLapTrendCard'
import { BossDamageDistributions } from './BossDamageDistributions'
import { useBossPerformanceOverview } from './hooks/useBossPerformanceData'

export default function BossStageTrends() {
  const { selectedGuild, selectedSeason, bossName, level } =
    useBossPerformanceOverview()
  return (
    <>
      <BossLapTrendCard />
      <BossPerformanceTrends
        selectedGuild={selectedGuild}
        selectedSeason={selectedSeason}
        bossFilter={bossName}
        levelFilter={level}
      />
      <BossDamageDistributions />
    </>
  )
}
