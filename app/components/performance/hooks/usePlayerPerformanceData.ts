'use client'
import { displayEncounter } from '../encounter-display'

import React, { useMemo, useState } from 'react'
import { useDataContext } from '@/app/lib/hooks/useDataContext'
import { Rarity } from '@tacticus/app-core/rarity-utils'
import { normalizeDisplayName } from '@/app/lib/utils/normalize'
import {
  usePerformanceCalculations,
  useRecalculatedSummaries
} from '@/app/components/performance'
import type { GuildVsClusterBossRow } from '@/app/lib/calculations/experimental/guild-vs-cluster'
import type { PerformanceSummary } from '@tacticus/app-core/performance.types'
import type {
  BossPerformanceFilter,
  CompareMode,
  PerformanceBossStats,
  PerformanceMode,
  TokenRatioMaps,
  TokenWeightingMode
} from '@/app/components/performance/types'
import { deriveParticipationShareRatiosFromSummaries } from '@tacticus/app-core/token-weighting'
import { aggregateByPlayer } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import {
  buildTargetWeightedCalculationSummaries,
  clampTargetLoopRange,
  filterTokenPerformanceByLoopRange,
  getTargetLoopList,
  hasCompleteTargetLoopCoverage,
  isFullTargetLoopRange,
  targetAggregateCalculationId
} from './player-performance-data/helpers'
import type {
  PlayerPerformancePageProps,
  TargetLoopRange
} from './player-performance-data/types'
import {
  buildBurnStatsLookup,
  buildBurnStatsSummary,
  buildTokenRatioState
} from './player-performance-data/model'
import { useReportQueries } from './player-performance-data/useReportQueries'

const historyScope: Rarity[] = ['Legendary', 'Mythic']
const seasonScope: Rarity[] = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  ...historyScope
]
const EMPTY_ROSTER_MEMBERSHIP = new Map<string, boolean>()

export function usePlayerPerformanceData({
  selectedGuild,
  selectedSeason,
  userRole
}: PlayerPerformancePageProps) {
  const { context, loading: contextLoading } = useDataContext()
  const [compareMode, setCompareMode] = useState<CompareMode>('guild')
  const [showBossDetail, setShowBossDetail] = useState(false)
  const [showChartLines, setShowChartLines] = useState(false)
  const [show5SeasonAvg, setShow5SeasonAvg] = useState(false)
  const [hideInactivePlayers, setHideInactivePlayers] = useState(true)
  const currentDisplayNames = React.useMemo(() => new Map<string, string>(), [])
  const latestDisplayNames = React.useMemo(() => new Map<string, string>(), [])
  const [bossDetailSearch, setBossDetailSearch] = useState('')
  const [selectedBossType, setSelectedBossType] = useState('all')
  const [bossPerformanceFilter, setBossPerformanceFilter] =
    useState<BossPerformanceFilter>('all')
  const [bossMinBattles, setBossMinBattles] = useState(0)
  const [performanceMode, setPerformanceMode] =
    useState<PerformanceMode>('battle-weighted')
  const [tokenWeightingMode, setTokenWeightingMode] =
    useState<TokenWeightingMode>('max')
  const [targetLoopRange, setTargetLoopRange] =
    useState<TargetLoopRange | null>(null)

  const [seasonRarities, setSeasonRarities] = useState<Rarity[]>(historyScope)
  const [historyRarities, setHistoryRarities] = useState<Rarity[]>(historyScope)
  const availableRarities = show5SeasonAvg ? historyScope : seasonScope
  const selectedRarities = show5SeasonAvg ? historyRarities : seasonRarities
  function setSelectedRarities(next: Rarity[]) {
    const filtered = next.filter((value) => availableRarities.includes(value))
    if (filtered.length)
      (show5SeasonAvg ? setHistoryRarities : setSeasonRarities)(filtered)
  }

  const hasCluster = !!context?.clusterCode
  const targetCompareMode: 'guild' | 'cluster' =
    compareMode === 'cluster' || compareMode === 'cluster-boss'
      ? 'cluster'
      : 'guild'
  // In Target Weighting `-boss` Compare variants mean mains only; primes default on.
  const targetIncludePrimes =
    compareMode !== 'guild-boss' && compareMode !== 'cluster-boss'
  const setTargetIncludePrimes = React.useCallback((next: boolean) => {
    setCompareMode((prev) => {
      const base =
        prev === 'cluster' || prev === 'cluster-boss' ? 'cluster' : 'guild'
      return next ? base : (`${base}-boss` as CompareMode)
    })
  }, [])
  const targetClusterCode = context?.clusterCode ?? ''
  const targetRaritiesKey = [...selectedRarities].sort().join(',')

  const queries = useReportQueries({
    selectedGuild,
    selectedSeason,
    userRole,
    selectedRarities,
    hasCluster,
    show5SeasonAvg,
    performanceMode,
    targetCompareMode,
    targetClusterCode,
    targetRaritiesKey,
    targetIncludePrimes
  })
  const {
    ranking,
    season,
    history,
    encounters,
    cluster,
    tokens,
    target,
    burn,
    membership,
    playerFiveSeasonData
  } = queries
  const targetWeightedRaw = target.data
  const playerSummaries = season.data
  const playerBossStats = encounters.data
  const guildVsClusterBoss = cluster.data
  const rosterMembershipData = membership.data
  const membershipLoaded = membership.isSuccess
  const tokenStats = tokens.data ?? null
  const tokenUsageBurnRows = useMemo(() => burn.data ?? [], [burn.data])
  const burnStatsLoading = burn.isLoading
  const rankingFailure = Boolean(ranking.isError && ranking.data == null)
  const rankingLoading = Boolean(
    ranking.isLoading ||
    (performanceMode === 'token-weighted' && tokens.isLoading)
  )
  const loading = Boolean(
    rankingLoading ||
    encounters.isLoading ||
    cluster.isLoading ||
    contextLoading
  )
  const playerMembershipMap = useMemo(
    () => rosterMembershipData ?? EMPTY_ROSTER_MEMBERSHIP,
    [rosterMembershipData]
  )

  const calculationSummaries: PerformanceSummary[] = Array.isArray(
    playerSummaries
  )
    ? (playerSummaries as PerformanceSummary[])
    : []

  const basePlayerSummaries = useRecalculatedSummaries({
    showFiveSeasonAvg: show5SeasonAvg,
    playerFiveSeasonData,
    compareMode,
    latestDisplayNames,
    currentDisplayNames,
    playerMembershipMap,
    selectedGuild,
    calculationSummaries
  })

  const fallbackTokenRatioMaps = React.useMemo<TokenRatioMaps>(
    () => ({
      max: deriveParticipationShareRatiosFromSummaries(
        basePlayerSummaries,
        'max'
      ),
      average: deriveParticipationShareRatiosFromSummaries(
        basePlayerSummaries,
        'average'
      )
    }),
    [basePlayerSummaries]
  )

  const tokenRatioState = React.useMemo(
    () =>
      buildTokenRatioState(tokenStats, fallbackTokenRatioMaps, show5SeasonAvg),
    [fallbackTokenRatioMaps, show5SeasonAvg, tokenStats]
  )

  const tokenContext =
    compareMode === 'cluster' || compareMode === 'cluster-boss'
      ? 'cluster'
      : 'guild'
  const appliedTokenRatioMaps = tokenRatioState.mapsByContext[tokenContext]
  const selectedTokenRatios = appliedTokenRatioMaps[tokenWeightingMode]
  const usingRpcTokenData = tokenRatioState.hasRpc[tokenContext]
  const tokenModeAvailable = selectedTokenRatios.size > 0
  const tokenModeUsesApproximation =
    performanceMode === 'token-weighted' &&
    tokenModeAvailable &&
    !usingRpcTokenData

  React.useEffect(() => {
    if (
      performanceMode !== 'token-weighted' ||
      rankingLoading ||
      rankingFailure
    ) {
      return
    }

    const currentRatios = appliedTokenRatioMaps[tokenWeightingMode]
    if (currentRatios.size > 0) {
      return
    }

    const alternateMode: TokenWeightingMode =
      tokenWeightingMode === 'average' ? 'max' : 'average'

    if (appliedTokenRatioMaps[alternateMode].size > 0) {
      setTokenWeightingMode(alternateMode)
      return
    }

    setPerformanceMode('battle-weighted')
  }, [
    appliedTokenRatioMaps,
    performanceMode,
    tokenWeightingMode,
    rankingLoading,
    rankingFailure
  ])

  const includePlayer = React.useCallback(
    (playerId?: string, name?: string, isActiveOverride?: boolean) => {
      if (!hideInactivePlayers) return true

      if (
        performanceMode === 'target-weighted' &&
        playerId &&
        playerId.trim().length > 0
      ) {
        return true
      }

      if (typeof isActiveOverride === 'boolean') {
        return isActiveOverride
      }

      if (!membershipLoaded || playerMembershipMap.size === 0) return true

      if (playerId) {
        const trimmedId = playerId.trim()
        const statusById = playerMembershipMap.get(trimmedId)
        if (statusById !== undefined) {
          return statusById
        }
      }

      const normalized = normalizeDisplayName(name)
      if (normalized) {
        const statusByName = playerMembershipMap.get(normalized)
        if (statusByName !== undefined) {
          return statusByName
        }
      }

      // Unmapped players with a userId are assumed active (e.g. renamed players).
      if (playerId && playerId.trim().length > 0) {
        return true
      }

      return false
    },
    [
      hideInactivePlayers,
      membershipLoaded,
      performanceMode,
      playerMembershipMap
    ]
  )

  const rawPerformanceBossStatsArray: PerformanceBossStats[] = Array.isArray(
    playerBossStats
  )
    ? (playerBossStats
        .filter((row) => {
          if (
            row.rarity &&
            !selectedRarities.some(
              (value) => value.toLowerCase() === row.rarity?.toLowerCase()
            )
          )
            return false
          return targetIncludePrimes || !row.encounterId
        })
        .map(displayEncounter) as PerformanceBossStats[])
    : []

  const targetLoopList = useMemo(
    () => getTargetLoopList(targetWeightedRaw),
    [targetWeightedRaw]
  )
  const targetLoopCoverageComplete = useMemo(
    () => hasCompleteTargetLoopCoverage(targetWeightedRaw),
    [targetWeightedRaw]
  )
  const targetLoopListKey = targetLoopList.join(',')
  const targetLoopFirst = targetLoopList[0]
  const targetLoopLast = targetLoopList[targetLoopList.length - 1]

  React.useEffect(() => {
    if (
      performanceMode !== 'target-weighted' ||
      show5SeasonAvg ||
      !targetLoopCoverageComplete ||
      targetLoopFirst === undefined ||
      targetLoopLast === undefined
    ) {
      setTargetLoopRange(null)
      return
    }

    setTargetLoopRange({ start: targetLoopFirst, end: targetLoopLast })
  }, [
    performanceMode,
    selectedGuild,
    selectedSeason,
    show5SeasonAvg,
    targetClusterCode,
    targetCompareMode,
    targetLoopCoverageComplete,
    targetLoopFirst,
    targetLoopListKey,
    targetLoopLast,
    targetRaritiesKey
  ])

  const setTargetLoopRangeClamped = React.useCallback(
    (nextStart: number, nextEnd: number) => {
      const nextRange = clampTargetLoopRange(nextStart, nextEnd, targetLoopList)
      if (!nextRange) return

      setTargetLoopRange(nextRange)
    },
    [targetLoopList]
  )

  const targetWeightedFilteredRaw = useMemo(() => {
    if (!targetWeightedRaw) return null
    if (!targetLoopCoverageComplete) return targetWeightedRaw
    if (targetLoopList.length <= 1) return targetWeightedRaw
    if (isFullTargetLoopRange(targetLoopRange, targetLoopList)) {
      return targetWeightedRaw
    }
    if (!targetLoopRange) return targetWeightedRaw

    return filterTokenPerformanceByLoopRange(targetWeightedRaw, targetLoopRange)
  }, [
    targetLoopCoverageComplete,
    targetLoopList,
    targetLoopRange,
    targetWeightedRaw
  ])

  const targetWeightedAggregateRows = useMemo(
    () =>
      targetWeightedFilteredRaw
        ? aggregateByPlayer(targetWeightedFilteredRaw)
        : [],
    [targetWeightedFilteredRaw]
  )

  // Keep recap token counts on the same filtered encounters as the target score.
  const recapTargets = useMemo(
    () =>
      targetWeightedFilteredRaw
        ? new Map(
            targetWeightedAggregateRows.map(
              (row) => [targetAggregateCalculationId(row), row] as const
            )
          )
        : undefined,
    [targetWeightedFilteredRaw, targetWeightedAggregateRows]
  )

  const targetWeightedScoresByPlayer = useMemo(() => {
    const map = new Map<string, number>()
    targetWeightedAggregateRows.forEach((row) => {
      if (row.weightedScore !== null) {
        map.set(targetAggregateCalculationId(row), row.weightedScore)
      }
    })
    return map
  }, [targetWeightedAggregateRows])

  const targetWeightedCalculationSummaries = useMemo(() => {
    if (performanceMode !== 'target-weighted') return basePlayerSummaries
    if (targetWeightedFilteredRaw === null) return []

    if (targetWeightedAggregateRows.length === 0) {
      return []
    }

    return buildTargetWeightedCalculationSummaries(
      basePlayerSummaries,
      targetWeightedAggregateRows
    )
  }, [
    basePlayerSummaries,
    performanceMode,
    targetWeightedAggregateRows,
    targetWeightedFilteredRaw
  ])

  const performanceCalculations = usePerformanceCalculations({
    summaries: targetWeightedCalculationSummaries,
    bossStats: rawPerformanceBossStatsArray,
    hideInactive: hideInactivePlayers,
    includePlayer,
    bossDetailSearch,
    selectedBossType,
    bossPerformanceFilter,
    bossMinBattles,
    compareMode,
    performanceMode,
    tokenRatiosByMode: appliedTokenRatioMaps,
    tokenWeightingMode,
    targetWeightedScoresByPlayer:
      performanceMode === 'target-weighted' && targetWeightedFilteredRaw
        ? targetWeightedScoresByPlayer
        : undefined
  })

  const {
    playerSummaries: playerSummariesArray,
    filteredBossStats: displayBossStats,
    bossDetailTypes,
    totalBossRows,
    hasBossFiltersActive,
    hiddenPlayerCount,
    chartMax,
    topPlayer,
    tokenModeActive
  } = performanceCalculations

  const burnStatsLookup = React.useMemo(
    () => buildBurnStatsLookup(tokenUsageBurnRows),
    [tokenUsageBurnRows]
  )
  const burnStatsSummary = React.useMemo(
    () =>
      buildBurnStatsSummary({
        showFiveSeasonAverage: show5SeasonAvg,
        rows: tokenUsageBurnRows,
        summaries: playerSummariesArray,
        lookup: burnStatsLookup
      }),
    [burnStatsLookup, playerSummariesArray, show5SeasonAvg, tokenUsageBurnRows]
  )

  const getBarColor = React.useCallback((value: number) => {
    if (!Number.isFinite(value) || value === 0) {
      return 'bg-(--card-border)'
    }
    if (value > 0) {
      return 'bg-accent-wh40k'
    }
    return 'bg-red-500'
  }, [])

  const resetBossDetailFilters = React.useCallback(() => {
    setBossDetailSearch('')
    setSelectedBossType('all')
    setBossPerformanceFilter('all')
    setBossMinBattles(0)
  }, [
    setBossDetailSearch,
    setSelectedBossType,
    setBossPerformanceFilter,
    setBossMinBattles
  ])
  const guildVsClusterBossArray: GuildVsClusterBossRow[] = Array.isArray(
    guildVsClusterBoss
  )
    ? guildVsClusterBoss.filter(
        (row) => targetIncludePrimes || row.encounter_type !== 'Prime'
      )
    : []
  const showNoDataCard =
    !rankingLoading && !rankingFailure && playerSummariesArray.length === 0
  const allHiddenByFilter = showNoDataCard && hiddenPlayerCount > 0
  const showBurnStatsCard = !show5SeasonAvg

  return {
    compareMode,
    setCompareMode,
    showBossDetail,
    setShowBossDetail,
    showChartLines,
    setShowChartLines,
    show5SeasonAvg,
    setShow5SeasonAvg,
    hideInactivePlayers,
    setHideInactivePlayers,
    bossDetailSearch,
    setBossDetailSearch,
    selectedBossType,
    setSelectedBossType,
    bossPerformanceFilter,
    setBossPerformanceFilter,
    bossMinBattles,
    setBossMinBattles,
    performanceMode,
    setPerformanceMode,
    tokenWeightingMode,
    setTokenWeightingMode,
    selectedRarities,
    setSelectedRarities,
    availableRarities,
    hasCluster,
    loading,
    rankingLoading,
    rankingFailure,
    rankingStale: Boolean(ranking.isError && ranking.data != null),
    retryRanking: () => void ranking.refetch(),
    extras: { burn, cluster, encounters, membership, history, tokens },
    historySeasons: queries.historySeasons,
    memberEncounters: rawPerformanceBossStatsArray,
    playerSummariesArray,
    displayBossStats,
    bossDetailTypes,
    totalBossRows,
    hasBossFiltersActive,
    hiddenPlayerCount,
    chartMax,
    topPlayer,
    tokenModeActive,
    getBarColor,
    resetBossDetailFilters,
    guildVsClusterBossArray,
    showNoDataCard,
    allHiddenByFilter,
    tokenModeUsesApproximation,
    tokenModeAvailable,
    burnStatsSummary,
    burnStatsLoading: showBurnStatsCard && Boolean(burnStatsLoading),
    showBurnStatsCard,
    targetLoopRange:
      performanceMode === 'target-weighted' &&
      targetLoopCoverageComplete &&
      targetLoopList.length > 1 &&
      targetLoopRange
        ? {
            availableLoops: targetLoopList,
            start: targetLoopRange.start,
            end: targetLoopRange.end
          }
        : null,
    setTargetLoopRange: setTargetLoopRangeClamped,
    targetIncludePrimes,
    setTargetIncludePrimes,
    // The heatmap is per season, so the pooled view has none.
    recapTargets,
    targetWeightedRaw: show5SeasonAvg
      ? null
      : (targetWeightedFilteredRaw ?? null)
  }
}
