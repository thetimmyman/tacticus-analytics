'use client'

import { useMemo, useState, memo, useEffect, useCallback } from 'react'
import { RaidSeasonRecap } from '@/app/components/season-recap/RaidSeasonRecap'
import { lapNumbering } from './dashboard-summary/lap-numbering'
import { Loader2 } from 'lucide-react'
import { useDebounce } from '@/app/hooks/useDebounce'
import {
  useTokenUsageByLoop,
  useTokenUsageByLoopAndSet,
  useDamageByBossLoop,
  useBossPerformanceMetrics,
  useGuildVsClusterBoss,
  useGuildVsClusterPrime,
  useTotalDamage,
  useMaxLoop
} from '@/app/lib/hooks/queries'
import { usePerformanceMonitor } from '@/app/lib/hooks/usePerformanceOptimized'
import LazyBattleLog from '@/app/components/LazyBattleLog'
import { BossPerformanceTrends } from '@/app/components/dashboard/BossPerformanceTrends'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { SystemHealthWidget } from '@/app/components/dashboard/SystemHealthWidget'
import { DataErrorBoundary } from '@/app/components/error'
import { SeasonForecastStrip, LapProjectionOverlay } from '@/app/components/ui'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import type { DashboardSummaryProps } from '@/app/components/dashboard-summary/types'
import {
  buildBossPerformanceSummaries,
  buildDashboardLoopAggregates,
  buildLapLedger,
  buildDamageLoopModel,
  buildLoopTokenData,
  buildLoopTokenDataBySet,
  buildPrimePerformanceSummaries
} from '@/app/components/dashboard-summary/model'
import { CommandCenterHeader } from '@/app/components/dashboard-summary/CommandCenterHeader'
import { PerformanceColumns } from '@/app/components/dashboard-summary/PerformanceColumns'
import { Panel } from '@tacticus/ui-kit'
import { ReportStatus, reportState } from './dashboard-summary/ReportStatus'
import { ChartsRow } from '@/app/components/dashboard-summary/ChartsRow'
import { LoopAnalysisSection } from '@/app/components/dashboard-summary/LoopAnalysisSection'
import {
  LapLedger,
  type LapLedgerState
} from '@/app/components/dashboard-summary/LapLedger'
import { TokensPerLapStackedChart } from '@/app/components/dashboard-summary/TokensPerLapStackedChart'

function DashboardSummary({
  selectedGuild,
  selectedSeason,
  recapLevels,
  hasCluster = true,
  isAlpha = false,
  initialForecast = null,
  initialOutlook = null,
  isLatestSeason = true
}: DashboardSummaryProps) {
  const guildDisplayLabel = useGuildDisplayLabel(selectedGuild)
  const showForecast =
    isAlpha &&
    isLatestSeason &&
    initialForecast != null &&
    initialForecast.season.seconds_remaining > 0

  usePerformanceMonitor('DashboardSummary.render')
  const { start: startCalculations, end: endCalculations } =
    usePerformanceMonitor('DashboardSummary.calculations')

  const [loadPieChart, setLoadPieChart] = useState(false)
  const [loadLineChart, setLoadLineChart] = useState(false)
  const [loadBarChart, setLoadBarChart] = useState(false)

  const [selectedRarities, setSelectedRarities] = useState<Rarity[]>([
    'Legendary',
    'Mythic'
  ])
  const [availableRarities] = useState<Rarity[]>([
    'Common',
    'Uncommon',
    'Rare',
    'Epic',
    'Legendary',
    'Mythic'
  ])

  const [expandedDashboardLoops, setExpandedDashboardLoops] = useState<
    Set<number>
  >(new Set())
  const [showLoopAnalysisTable, setShowLoopAnalysisTable] = useState(false)
  const [selectedDashboardBoss, setSelectedDashboardBoss] = useState<
    string | null
  >(null)
  const [showPrimesOnly, setShowPrimesOnly] = useState(false)

  const debouncedGuild = useDebounce(selectedGuild, 300)
  const debouncedSeason = useDebounce(selectedSeason, 300)

  const {
    data: totalDamageData,
    isError: damageUnavailable,
    refetch: retryDamage
  } = useTotalDamage(debouncedGuild || '', debouncedSeason || '', {
    enabled: !!debouncedGuild && !!debouncedSeason
  })
  const { data: maxLoopData } = useMaxLoop(
    debouncedGuild || '',
    debouncedSeason || '',
    { enabled: !!debouncedGuild && !!debouncedSeason }
  )

  useEffect(() => {
    if (totalDamageData !== undefined && maxLoopData !== undefined) {
      startCalculations()
      endCalculations()
    }
  }, [totalDamageData, maxLoopData, startCalculations, endCalculations])

  const { data: tokenUsageByLoop, ...tokenUsageQuery } = useTokenUsageByLoop(
    debouncedGuild || '',
    debouncedSeason || '',
    {
      enabled: loadPieChart && !!debouncedGuild && !!debouncedSeason,
      rarities: selectedRarities
    }
  )
  const { data: tokenUsageByLoopAndSet, ...setQuery } =
    useTokenUsageByLoopAndSet(debouncedGuild || '', debouncedSeason || '', {
      enabled: loadBarChart && !!debouncedGuild && !!debouncedSeason,
      rarities: selectedRarities
    })
  const { data: bossPerformanceData, ...performanceQuery } =
    useBossPerformanceMetrics(debouncedGuild || '', debouncedSeason || '', {
      enabled: loadPieChart && !!debouncedGuild && !!debouncedSeason,
      rarities: selectedRarities
    })
  const { data: clusterComparison } = useGuildVsClusterBoss(
    debouncedGuild || '',
    debouncedSeason || '',
    { enabled: loadPieChart && !!debouncedGuild && !!debouncedSeason }
  )
  const { data: primeClusterComparison } = useGuildVsClusterPrime(
    debouncedGuild || '',
    debouncedSeason || '',
    { enabled: loadPieChart && !!debouncedGuild && !!debouncedSeason }
  )
  const { data: damageByBossLoop, ...damageByBossLoopQuery } =
    useDamageByBossLoop(debouncedGuild || '', debouncedSeason || '', {
      enabled: loadLineChart && !!debouncedGuild && !!debouncedSeason
    })

  const bossPerformance = useMemo(
    () => buildBossPerformanceSummaries(bossPerformanceData, clusterComparison),
    [bossPerformanceData, clusterComparison]
  )
  const primePerformance = useMemo(
    () =>
      buildPrimePerformanceSummaries(
        bossPerformanceData,
        primeClusterComparison
      ),
    [bossPerformanceData, primeClusterComparison]
  )
  const damageLoopModel = useMemo(
    () => buildDamageLoopModel(damageByBossLoop),
    [damageByBossLoop]
  )
  const seasonLap = useMemo(() => {
    const rows = damageByBossLoop?.data
    return Array.isArray(rows) && rows.length
      ? lapNumbering(rows.map((row) => row.loop))
      : undefined
  }, [damageByBossLoop])
  const processedDamageByBossLoop = damageLoopModel.processed
  const damageBossSeries = damageLoopModel.bosses
  const primeStatusLookup = damageLoopModel.primeStatus

  // Must precede the early return (hooks rules).
  const loopTokenData = useMemo(
    () => buildLoopTokenData(tokenUsageByLoop, maxLoopData ?? 0, seasonLap),
    [tokenUsageByLoop, maxLoopData, seasonLap]
  )

  // Must be declared after loopTokenData (TDZ in production).
  const dashboardLoopAggregates = useMemo(
    () =>
      buildDashboardLoopAggregates(
        processedDamageByBossLoop,
        damageBossSeries,
        primeStatusLookup,
        loopTokenData
      ),
    [
      processedDamageByBossLoop,
      damageBossSeries,
      primeStatusLookup,
      loopTokenData
    ]
  )

  const lapLedgerRows = useMemo(
    () => buildLapLedger(damageByBossLoop, tokenUsageByLoop),
    [damageByBossLoop, tokenUsageByLoop]
  )
  let lapLedgerState: LapLedgerState = 'ready'
  if (damageByBossLoopQuery.isError) {
    lapLedgerState = 'unavailable'
  } else if (
    damageByBossLoopQuery.isPending ||
    (tokenUsageQuery.isPending && !tokenUsageQuery.isError)
  ) {
    lapLedgerState = 'loading'
  }

  const toggleDashboardLoopExpanded = useCallback((loopIndex: number) => {
    setExpandedDashboardLoops((prev) => {
      const newSet = new Set(prev)
      if (newSet.has(loopIndex)) {
        newSet.delete(loopIndex)
      } else {
        newSet.add(loopIndex)
      }
      return newSet
    })
  }, [])

  useEffect(() => {
    const timers = [
      setTimeout(() => setLoadPieChart(true), 500),
      setTimeout(() => setLoadLineChart(true), 700),
      setTimeout(() => setLoadBarChart(true), 900)
    ]

    return () => timers.forEach((timer) => clearTimeout(timer))
  }, [selectedGuild, selectedSeason]) // Reset on filter change

  // Must precede the early return.
  const loopTokenDataBySet = useMemo(
    () =>
      buildLoopTokenDataBySet(
        tokenUsageByLoopAndSet,
        maxLoopData ?? 0,
        seasonLap
      ),
    [tokenUsageByLoopAndSet, maxLoopData, seasonLap]
  )

  if (
    !selectedGuild ||
    !selectedSeason ||
    selectedGuild !== debouncedGuild ||
    selectedSeason !== debouncedSeason
  ) {
    return (
      <div className="min-h-screen bg-wh40k flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto mb-4 h-6 w-6 animate-spin text-primary-wh40k" />
          <p className="text-primary-wh40k">Loading dashboard data...</p>
          <p className="text-sm text-secondary-wh40k mt-2">
            {`Guild: ${selectedGuild ? guildDisplayLabel : 'Loading...'} • Season: ${selectedSeason || 'Loading...'}`}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="kit-stack min-w-0 text-primary-wh40k">
      <CommandCenterHeader
        actions={
          <RaidSeasonRecap
            guild={selectedGuild}
            guildLabel={guildDisplayLabel}
            season={selectedSeason}
            levels={recapLevels}
          />
        }
        guild={guildDisplayLabel}
        selectedSeason={selectedSeason}
        isLatestSeason={isLatestSeason}
        totalDamage={totalDamageData}
        damageUnavailable={damageUnavailable}
        retryDamage={() => void retryDamage()}
        laps={lapLedgerRows}
        lapState={lapLedgerState}
        tokensUnavailable={tokenUsageQuery.isError}
        availableRarities={availableRarities}
        selectedRarities={selectedRarities}
        setSelectedRarities={setSelectedRarities}
      />

      {/* API key health banner */}
      {/* Disabled on user request. */}
      {/* <ApiKeyHealthBanner /> */}

      {/* System health: shown on an issue or to leaders */}
      <SystemHealthWidget />

      <div
        id="raid-laps"
        tabIndex={-1}
        className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <LapLedger
          state={lapLedgerState}
          rows={lapLedgerRows}
          season={selectedSeason}
          isLatestSeason={isLatestSeason}
          rarities={selectedRarities}
        />
      </div>

      <div
        id="raid-targets"
        tabIndex={-1}
        className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <PerformanceColumns
          targetState={reportState(performanceQuery)}
          retryTargets={() => void performanceQuery.refetch()}
          tokenState={reportState(tokenUsageQuery)}
          retryTokens={() => void tokenUsageQuery.refetch()}
          bossPerformance={bossPerformance}
          primePerformance={primePerformance}
          hasCluster={hasCluster}
          loopTokenData={loopTokenData}
        />
      </div>

      <div
        id="raid-charts"
        tabIndex={-1}
        className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <ChartsRow
          targetState={reportState(performanceQuery)}
          damageState={reportState(damageByBossLoopQuery)}
          retryDamage={() => void damageByBossLoopQuery.refetch()}
          bossPerformance={bossPerformance}
          processedDamageByBossLoop={processedDamageByBossLoop}
          damageBossSeries={damageBossSeries}
        />
      </div>

      <div
        id="raid-analysis"
        tabIndex={-1}
        className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        {!dashboardLoopAggregates.length ? (
          <Panel title="Lap analysis" headingLevel={2}>
            <ReportStatus
              state={reportState(damageByBossLoopQuery)}
              retry={() => void damageByBossLoopQuery.refetch()}
              empty="No laps to compare"
              name="Lap analysis"
            />
          </Panel>
        ) : (
          <LoopAnalysisSection
            dashboardLoopAggregates={dashboardLoopAggregates}
            selectedDashboardBoss={selectedDashboardBoss}
            setSelectedDashboardBoss={setSelectedDashboardBoss}
            showPrimesOnly={showPrimesOnly}
            setShowPrimesOnly={setShowPrimesOnly}
            showLoopAnalysisTable={showLoopAnalysisTable}
            setShowLoopAnalysisTable={setShowLoopAnalysisTable}
            expandedDashboardLoops={expandedDashboardLoops}
            toggleDashboardLoopExpanded={toggleDashboardLoopExpanded}
          />
        )}
      </div>

      {/* Season forecast strip (alpha-gated), above the per-lap chart. */}
      {showForecast && (
        <SeasonForecastStrip
          season={initialForecast.season}
          tokens={initialForecast.tokens}
          bombs={initialForecast.bombs}
          outlook={initialOutlook}
          totalPlayers={initialForecast.per_player.length}
        />
      )}

      <TokensPerLapStackedChart
        state={reportState(setQuery)}
        retry={() => void setQuery.refetch()}
        loopTokenDataBySet={loopTokenDataBySet}
      />

      {/* Lap projection summary panel (alpha-gated). */}
      {showForecast && initialForecast.lap_projection && (
        <LapProjectionOverlay
          lapProjection={initialForecast.lap_projection}
          tokens={initialForecast.tokens}
        />
      )}

      {/* Boss performance trends */}
      <div
        id="raid-trends"
        tabIndex={-1}
        className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <BossPerformanceTrends
          selectedGuild={selectedGuild}
          selectedSeason={selectedSeason}
          className="mb-6"
        />
      </div>

      {/* Battle log, lazy loaded */}
      <div
        id="raid-log"
        tabIndex={-1}
        className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <DataErrorBoundary fallbackMessage="Failed to load battle log">
          <LazyBattleLog
            seasonLap={seasonLap}
            selectedGuild={selectedGuild}
            selectedSeason={selectedSeason}
          />
        </DataErrorBoundary>
      </div>
    </div>
  )
}

export default memo(DashboardSummary)
