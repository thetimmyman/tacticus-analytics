'use client'

import { useMemo } from 'react'
import {
  usePlayerDamageByBossLoop,
  useDamageByBossLoop
} from '@/app/lib/hooks/queries'
import type { BossStatDetail } from './types'
import { BossPerformanceTable } from './boss-detail/BossPerformanceTable'
import { LoopAnalysisSection } from './boss-detail/LoopAnalysisSection'
import { TargetComparison } from './boss-detail/TargetComparison'
import { playerLaps } from './boss-detail/report-laps'

interface BossDetailSectionProps {
  bossStats: Record<string, BossStatDetail>
  primeStats: Record<string, BossStatDetail>
  hasValidCluster: boolean
  playerName: string
  guildCode?: string
  season?: string
  guildLabel?: string
  homeGuild?: string
  showHomeRank?: boolean
}

export function BossDetailSection({
  bossStats,
  primeStats,
  hasValidCluster,
  playerName,
  guildCode,
  season,
  guildLabel = 'vs Guild',
  showHomeRank,
  homeGuild = 'Player’s guild'
}: BossDetailSectionProps) {
  const player = usePlayerDamageByBossLoop(
    guildCode ?? '',
    season ?? '',
    playerName,
    {
      enabled: Boolean(guildCode && season && playerName)
    }
  )
  const guild = useDamageByBossLoop(guildCode ?? '', season ?? '', {
    enabled: Boolean(guildCode && season)
  })
  const laps = useMemo(
    () =>
      playerLaps(
        player.data?.detailedData ?? [],
        guild.data?.detailedData ?? []
      ),
    [player.data, guild.data]
  )
  const bosses = Object.entries(bossStats ?? {}).filter(
    ([, stats]) => (stats.encounterId ?? 0) === 0
  )
  const primes = Object.entries(primeStats ?? {})
  const common = {
    laps,
    season,
    hasValidCluster,
    guildLabel,
    showHomeRank,
    failed: player.isError,
    pending: player.isLoading
  }

  if (
    !bosses.length &&
    !primes.length &&
    !player.data?.detailedData?.length &&
    !player.isError &&
    !player.isLoading
  ) {
    return (
      <p className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-secondary-wh40k">
        No boss performance data recorded for this player in the selected
        season.
      </p>
    )
  }

  return (
    <div className="min-w-0 space-y-4">
      <BossPerformanceTable
        {...common}
        title="Boss Performance"
        entries={bosses}
      />
      <BossPerformanceTable
        {...common}
        title="Prime Performance"
        entries={primes}
        primes
      />
      {(bosses.length > 0 || primes.length > 0) && (
        <TargetComparison
          bosses={bosses}
          primes={primes}
          guildLabel={guildLabel}
          hasValidCluster={hasValidCluster}
        />
      )}
      {player.isLoading && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading lap results…
        </p>
      )}
      {player.isError && (
        <LapError scope="player" retry={() => void player.refetch()} />
      )}
      {guild.isError && (
        <LapError scope="guild" retry={() => void guild.refetch()} />
      )}
      {!!player.data?.detailedData?.length && (
        <LoopAnalysisSection laps={laps} guildName={homeGuild} />
      )}
    </div>
  )
}

function LapError({
  scope,
  retry
}: {
  scope: 'guild' | 'player'
  retry: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm">
      <p role="alert">Could not load {scope} laps.</p>
      <button
        type="button"
        className="min-h-11 rounded-lg border border-(--card-border) px-3 font-semibold hover:bg-(--hover-bg)"
        onClick={retry}
      >
        Retry {scope} laps
      </button>
    </div>
  )
}
