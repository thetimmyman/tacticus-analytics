'use client'

import { EmptyState, Panel } from '@tacticus/ui-kit'
import { useMemo, useState } from 'react'
import { normalizeRarity, type Rarity } from '@tacticus/app-core/rarity-utils'

import { useMemoryMonitor, usePerformance } from '@/app/hooks/usePerformance'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { BossLeaderboardResults } from './boss-leaderboards/BossLeaderboardResults'
import { BossLeaderboardsCalculationsFAQ } from './boss-leaderboards/BossLeaderboardsCalculationsFAQ'
import { BossSelectionControls } from './boss-leaderboards/BossSelectionControls'
import { useBossLeaderboardData } from './boss-leaderboards/useBossLeaderboardData'
import {
  getLevelDisplay,
  groupBossesByLevel,
  sortBossLevels,
  type RankBy
} from './boss-leaderboards/model'

interface BossLeaderboardsProps {
  initialSeason: string
  userGuild: string
}

export default function BossLeaderboards({
  initialSeason,
  userGuild
}: BossLeaderboardsProps) {
  usePerformance('BossLeaderboards', {
    threshold: 50,
    trackRerenders: true
  })
  useMemoryMonitor('BossLeaderboards', 75)
  const [includeSinglePass, setIncludeSinglePass] = useState(false)
  const [rankBy, setRankBy] = useState<RankBy>('max')
  const {
    context,
    selectedBossId,
    setSelectedBossId,
    availableBosses,
    singlePassBosses,
    availableRarities,
    defaultRarities,
    selectedRarities,
    setSelectedRarities,
    resetSelectedRarities,
    leaderboardData,
    avgLeaderboardData,
    heroMappings,
    guildLabels,
    selectedBoss,
    filteredBosses,
    loading,
    failed,
    missingAverages,
    retry,
    noAccess,
    displayLap
  } = useBossLeaderboardData(initialSeason, includeSinglePass)

  const singlePassStages = sortBossLevels(groupBossesByLevel(singlePassBosses))
    .slice()
    .reverse()
  const bossesByLevel = groupBossesByLevel(filteredBosses)
  const levels = sortBossLevels(bossesByLevel)
  const activeLevel = selectedBoss
    ? getLevelDisplay(selectedBoss.set, selectedBoss.rarity)
    : (levels[0] ?? '')
  const rarityCounts = useMemo(() => {
    const counts: Partial<Record<Rarity, number>> = {}
    for (const boss of availableBosses) {
      const rarity = normalizeRarity(boss.rarity)
      if (rarity) counts[rarity] = (counts[rarity] ?? 0) + 1
    }
    return counts
  }, [availableBosses])
  const displayedData = rankBy === 'avg' ? avgLeaderboardData : leaderboardData
  const renderGuild = (guild: string) =>
    guildLabels[guild] ?? formatGuildDisplayLabel(null, guild)

  if (noAccess)
    return (
      <Panel>
        <EmptyState title="Guild membership required" size="sm">
          Join a guild to view boss standings.
        </EmptyState>
      </Panel>
    )
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <BossSelectionControls
        contextLabel={
          context.clusterCode
            ? `Cluster: ${context.clusterCode}`
            : `Guild: ${context.guildCode ? renderGuild(context.guildCode) : 'All'}`
        }
        season={initialSeason}
        bossCount={filteredBosses.length}
        availableRarities={availableRarities}
        selectedRarities={selectedRarities}
        defaultRarities={defaultRarities}
        rarityCounts={rarityCounts}
        onRaritiesChange={setSelectedRarities}
        onRaritiesReset={resetSelectedRarities}
        singlePassStages={singlePassStages}
        includeSinglePass={includeSinglePass}
        onIncludeSinglePassChange={setIncludeSinglePass}
        rankBy={rankBy}
        onRankByChange={setRankBy}
        levels={levels}
        activeLevel={activeLevel}
        bossesByLevel={bossesByLevel}
        selectedBossId={selectedBossId}
        onBossSelect={setSelectedBossId}
      />

      <BossLeaderboardResults
        season={initialSeason}
        activeLevel={activeLevel}
        selectedBoss={selectedBoss}
        rankBy={rankBy}
        loading={loading}
        failed={failed}
        retry={retry}
        missingAverages={missingAverages}
        displayLap={displayLap}
        entries={displayedData}
        heroMappings={heroMappings}
        guildLabels={guildLabels}
        userGuild={userGuild}
      />

      <BossLeaderboardsCalculationsFAQ />
    </div>
  )
}
