'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import type {
  TokenUsageData,
  TokenUsageResponse,
  BossPerformanceData,
  Boss
} from '../types'
import { BOSS_DISPLAY_NAMES } from '../types'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { extractErrorMessage } from '@/app/lib/utils/error-message'

interface UseMemberDataOptions {
  userGuildCode: string
  selectedSeason: string
}

interface UseMemberDataReturn {
  tokenData: Record<string, TokenUsageData>
  tokenDataError: string | null
  /** True while the first availability fetch is in flight; an empty map then means loading, not missing data. */
  tokenDataLoading: boolean
  refetchTokenData: () => void
  bossPerformanceData: Record<string, BossPerformanceData[]>
  performanceError: boolean
  performanceLoading: boolean
  retryPerformance: () => void
  availableBosses: Boss[]
  isLoading: boolean
}

export const memberDataKeys = {
  bosses: () => ['memberData', 'bosses'] as const,
  tokenUsage: (guild: string, season: string) =>
    ['memberData', 'tokenUsage', guild, season] as const,
  bossPerformance: (guild: string, season: string) =>
    ['memberData', 'bossPerformance', guild, season] as const
}

export function useMemberData({
  userGuildCode,
  selectedSeason
}: UseMemberDataOptions): UseMemberDataReturn {
  const supabase = useMemo(() => dbClient(), [])

  const { data: availableBosses = [] } = useQuery({
    queryKey: memberDataKeys.bosses(),
    queryFn: async () => {
      const { data } = await supabase
        .from('boss_mapping')
        .select('boss_type')
        .order('boss_type')

      if (!data) return []

      const bossData = data as Array<{ boss_type: string }>
      const uniqueBossTypes = [
        ...new Set(bossData.map((item) => item.boss_type))
      ]
      return uniqueBossTypes.map((bossType) => ({
        boss_type: bossType,
        display_name:
          BOSS_DISPLAY_NAMES[bossType] || getBossDisplayName(bossType),
        encounter_index: 0,
        boss_name: bossType
      }))
    },
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000
  })

  const tokenUsageQuery = useQuery({
    queryKey: memberDataKeys.tokenUsage(userGuildCode, selectedSeason),
    queryFn: async () => {
      const response = await fetch(
        `/api/members/token-usage?guild=${userGuildCode}&season=${selectedSeason}`,
        { cache: 'no-store' }
      )
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(
          extractErrorMessage(
            payload,
            'Token availability data is temporarily unavailable'
          )
        )
      }

      if (!Array.isArray(payload))
        throw new Error('Token availability data is temporarily unavailable')
      const data = payload as TokenUsageResponse[]
      const tokenMap: Record<string, TokenUsageData> = {}
      const norm = (name?: string | null) => (name ?? '').trim().toLowerCase()

      const duplicate = new Set<string>()
      for (const row of data) {
        if (row.player_id) tokenMap['player:' + row.player_id] = row
        if (row.user_id) tokenMap['user:' + row.user_id] = row
        const name = norm(row.display_name)
        if (!name) continue
        const key = 'norm:' + name
        if (tokenMap[key]) duplicate.add(key)
        tokenMap[key] = row
      }
      for (const key of duplicate) delete tokenMap[key]
      return tokenMap
    },
    enabled: !!selectedSeason,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000
  })
  const tokenData = tokenUsageQuery.data ?? {}
  const tokenDataError =
    tokenUsageQuery.error instanceof Error
      ? tokenUsageQuery.error.message
      : tokenUsageQuery.error
        ? 'Token availability data is temporarily unavailable'
        : null

  const {
    data: bossPerformanceData = {},
    isLoading: isPerfLoading,
    isError: performanceError,
    refetch: fetchPerformance
  } = useQuery({
    queryKey: memberDataKeys.bossPerformance(userGuildCode, selectedSeason),
    queryFn: async () => {
      const response = await fetch(
        `/api/members/boss-performance?guild=${userGuildCode}&season=${selectedSeason}`
      )
      if (!response.ok) throw new Error('Boss results unavailable')
      const results = await response.json()
      if (
        !results ||
        typeof results !== 'object' ||
        Array.isArray(results) ||
        !Object.values(results).every(Array.isArray)
      )
        throw new Error('Boss results unavailable')
      return results as Record<string, BossPerformanceData[]>
    },
    enabled: !!selectedSeason,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000
  })

  return {
    tokenData,
    tokenDataError,
    tokenDataLoading: tokenUsageQuery.isLoading,
    refetchTokenData: () => {
      void tokenUsageQuery.refetch()
    },
    bossPerformanceData,
    performanceError,
    performanceLoading: isPerfLoading,
    retryPerformance: () => void fetchPerformance(),
    availableBosses,
    isLoading: tokenUsageQuery.isLoading || isPerfLoading
  }
}
