'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  usePlayerBossPerformance,
  usePlayerPerformanceSummary,
  useGuildVsClusterBossPerformance
} from '@/app/lib/hooks/queries'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { dbClient } from '@/app/lib/db/client'
import type { FiveSeasonPlayerRow } from '@/app/components/performance'
import type { SeasonTokenStats } from '@tacticus/app-core/tokens.types'
import type { TokenPerformanceData } from '@/app/(dashboard)/guild-management/upcoming-assignments/types'

import type { PerformanceMode } from '../../types'
import { fiveSeasonWindow, mergeSeasonTokenPerformance } from './helpers'
import { queryKeys } from './query-keys'
import { buildPlayerMembershipMap } from './model'
import type {
  PlayerMappingStatusRow,
  PlayerPerformancePageProps
} from './types'
import { useTokenBurnRows } from './useTokenBurnRows'

const EMPTY_ROSTER_MEMBERSHIP = new Map<string, boolean>()
const EMPTY_WINDOW: FiveSeasonPlayerRow[] = []

interface Scope extends PlayerPerformancePageProps {
  selectedRarities: Rarity[]
  hasCluster: boolean
  show5SeasonAvg: boolean
  performanceMode: PerformanceMode
  targetClusterCode: string
  targetRaritiesKey: string
  targetIncludePrimes: boolean
  targetCompareMode: 'guild' | 'cluster'
}

export function useReportQueries({
  selectedGuild,
  selectedSeason,
  userRole,
  selectedRarities,
  hasCluster,
  show5SeasonAvg,
  performanceMode,
  targetClusterCode,
  targetRaritiesKey,
  targetIncludePrimes,
  targetCompareMode
}: Scope) {
  const encounters = usePlayerBossPerformance(selectedGuild, selectedSeason, {
    rarities: selectedRarities
  })
  const season = usePlayerPerformanceSummary(selectedGuild, selectedSeason, {
    rarities: selectedRarities
  })
  const cluster = useGuildVsClusterBossPerformance(
    selectedGuild,
    selectedSeason,
    {
      enabled: hasCluster,
      rarities: selectedRarities
    }
  )

  const currentSeasonNum = parseInt(selectedSeason) || 0
  // Token and Target scoring pool these seasons, like the Battle average.
  const historySeasons = useMemo(
    () => (show5SeasonAvg ? fiveSeasonWindow(currentSeasonNum) : []),
    [currentSeasonNum, show5SeasonAvg]
  )

  const history = useQuery({
    queryKey: queryKeys.fiveSeasonAverages(selectedGuild, currentSeasonNum),
    queryFn: async () => {
      // The RPC joins player_mapping (no browser grants), so it goes through a
      // service-role route with a guild membership gate.
      const params = new URLSearchParams({
        guild: selectedGuild,
        season: String(currentSeasonNum)
      })
      const res = await fetch(
        `/api/performance/five-season-averages?${params.toString()}`
      )
      if (!res.ok) {
        throw new Error(
          `five-season averages fetch failed: ${res.status} ${res.statusText}`
        )
      }
      const rows = await res.json()
      if (!Array.isArray(rows))
        throw new Error('Historical performance is unavailable')
      return rows as FiveSeasonPlayerRow[]
    },
    enabled: show5SeasonAvg && !!selectedGuild && historySeasons.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  })

  const membership = useQuery({
    queryKey: queryKeys.rosterMembership(selectedGuild),
    queryFn: async () => {
      const supabase = dbClient()
      const { data, error } = await supabase
        .from('player_mapping')
        .select('player_id, display_name, is_current, is_active')
        .eq('guild_code', selectedGuild)

      if (error) throw error

      const entries = Array.isArray(data)
        ? (data as PlayerMappingStatusRow[])
        : []
      return buildPlayerMembershipMap(entries)
    },
    enabled: !!selectedGuild,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
    placeholderData: EMPTY_ROSTER_MEMBERSHIP
  })

  const seasonNumber = parseInt(selectedSeason, 10)
  const includeCluster = hasCluster
  const tokens = useQuery({
    queryKey: queryKeys.tokenStats(
      selectedGuild,
      seasonNumber,
      includeCluster,
      show5SeasonAvg ? 5 : 1
    ),
    queryFn: async () => {
      const supabase = dbClient()
      const fetchSeason = async (
        season: number
      ): Promise<SeasonTokenStats[]> => {
        const { data, error } = await supabase.rpc('get_season_token_stats', {
          p_guild_code: selectedGuild,
          p_season: season,
          p_include_cluster: includeCluster
        })

        if (error) throw error

        return Array.isArray(data) ? (data as SeasonTokenStats[]) : []
      }
      const seasons = show5SeasonAvg
        ? historySeasons.map(Number)
        : [seasonNumber]
      return (await Promise.all(seasons.map(fetchSeason))).flat()
    },
    enabled: !!selectedGuild && !!selectedSeason && !Number.isNaN(seasonNumber),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  })

  const burn = useTokenBurnRows(
    selectedGuild,
    selectedSeason,
    !!selectedGuild && !!selectedSeason && !show5SeasonAvg,
    userRole
  )

  const target = useQuery({
    queryKey: queryKeys.targetWeightedTokenPerformance(
      selectedGuild,
      selectedSeason,
      targetCompareMode,
      targetClusterCode,
      targetRaritiesKey,
      targetIncludePrimes,
      show5SeasonAvg ? 5 : 1
    ),
    queryFn: async (): Promise<TokenPerformanceData> => {
      const fetchSeason = async (
        season: string
      ): Promise<TokenPerformanceData> => {
        const params = new URLSearchParams({ guild_code: selectedGuild })
        if (season) params.set('season', season)
        params.set('compare_mode', targetCompareMode)
        if (targetCompareMode === 'cluster' && targetClusterCode) {
          params.set('cluster_code', targetClusterCode)
        }
        if (targetRaritiesKey) params.set('rarities', targetRaritiesKey)
        // Loop ranges are single-season, so the pooled view skips per-loop data.
        if (!show5SeasonAvg) params.set('include_per_loop', 'true')
        // Historical view: keep players who left the roster. Assignment surfaces leave this off.
        params.set('include_historical_players', 'true')
        if (targetIncludePrimes) params.set('include_primes', 'true')
        const res = await fetch(
          `/api/upcoming/token-performance?${params.toString()}`
        )
        if (!res.ok)
          throw new Error(
            'Target performance is unavailable for the selected period'
          )
        return (await res.json()) as TokenPerformanceData
      }

      if (!show5SeasonAvg) return fetchSeason(selectedSeason)

      // A missing season would skew the pooled score, so show none instead.
      const perSeason = await Promise.all(
        historySeasons.map(async (season) => ({
          season,
          data: await fetchSeason(season)
        }))
      )
      return mergeSeasonTokenPerformance(perSeason)
    },
    enabled:
      !!selectedGuild &&
      performanceMode === 'target-weighted' &&
      (!show5SeasonAvg || historySeasons.length > 0) &&
      (targetCompareMode === 'guild' || !!targetClusterCode),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  })

  const ranking =
    performanceMode === 'target-weighted'
      ? target
      : show5SeasonAvg
        ? history
        : season
  const windowRows = history.data ?? EMPTY_WINDOW
  const playerFiveSeasonData = useMemo(
    () =>
      windowRows.filter(
        (row) =>
          !row.rarity ||
          selectedRarities.some(
            (r) => r.toLowerCase() === row.rarity?.toLowerCase()
          )
      ),
    [windowRows, selectedRarities]
  )
  return {
    ranking,
    season,
    history,
    encounters,
    cluster,
    tokens,
    target,
    burn,
    membership,
    playerFiveSeasonData,
    historySeasons
  }
}
