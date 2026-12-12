'use client'

import { useMemo } from 'react'
import { scopedBattles, seasonUsage, type UsageSnapshot } from '../usage-report'
import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import { logQuery } from '@tacticus/app-core/performance-monitor'
import type { Rarity } from '@/app/lib/config'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'

import {
  type GuildTokenAvailabilityRow,
  type BattleDataRow,
  DEFAULT_RARITIES
} from '../types'
import {
  fetchSeasonForecast,
  type SeasonForecastEnvelope
} from '@/app/lib/season-forecast/forecast-service'
import { mergeLapProjection } from '@/app/lib/season-forecast/lap-projection-display'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'
import type { PlayerTokenPaceRow } from '@/app/lib/season-forecast/season-token-economy'

interface UseTokenUsageDataOptions {
  guildCode: string
  season: string
  selectedRarities: Rarity[]
  enabled?: boolean
  enableForecast?: boolean
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return
  if (signal.reason) throw signal.reason
  const error = new Error('Aborted')
  error.name = 'AbortError'
  throw error
}

async function fetchBattleHistory(
  guildCode: string,
  seasons: string[],
  rarities: Rarity[],
  signal?: AbortSignal
): Promise<BattleDataRow[]> {
  const params = new URLSearchParams({
    guild: guildCode,
    seasons: seasons.join(','),
    rarities: rarities.join(',')
  })
  const response = await fetch(`/api/members/token-usage/battles?${params}`, {
    signal
  })
  if (!response.ok) {
    if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop')
      throw new Error('Saved battle history is unavailable')
    throw new Error('Report source unavailable')
  }
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop')
      throw new Error('Saved battle history is malformed')
    throw new Error('Report source unavailable')
  }
  return body as BattleDataRow[]
}

// /api/guild-tokens: the same source as GR Availability and the Discord /tokens overview.
async function fetchGuildTokens(
  guildCode: string,
  season: string,
  signal?: AbortSignal
): Promise<GuildTokenAvailabilityRow[]> {
  const params = new URLSearchParams({ guild: guildCode, season })
  const response = await fetch(`/api/guild-tokens?${params}`, { signal })
  if (!response.ok) {
    if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop')
      throw new Error('Saved token availability is unavailable')
    throw new Error('Report source unavailable')
  }
  const body = (await response.json()) as { players?: unknown }
  if (!body || !Array.isArray(body.players)) {
    if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop')
      throw new Error('Saved token availability is malformed')
    throw new Error('Report source unavailable')
  }
  // TokenUsage passes these rows on to GRAvailability to avoid a second request.
  return body.players as GuildTokenAvailabilityRow[]
}

// Rotation-aware outlook via the auth-gated route (the sim is server-only).
// Failures fall back to the envelope's projection; pace rows are role-scoped.
interface SeasonOutlookRouteResponse {
  projection: SeasonOutlookProjection | null
  players: PlayerTokenPaceRow[] | null
}

async function fetchSeasonOutlookProjection(
  guildCode: string,
  season: string,
  signal?: AbortSignal
): Promise<SeasonOutlookRouteResponse> {
  const params = new URLSearchParams({ guildCode, season })
  const response = await fetch(`/api/season-forecast/outlook?${params}`, {
    signal
  })
  if (!response.ok) return { projection: null, players: null }
  const body = (await response.json()) as Partial<SeasonOutlookRouteResponse>
  return {
    projection: body?.projection ?? null,
    players: body?.players ?? null
  }
}

async function fetchTokenUsageData(
  guildCode: string,
  season: string,
  enableForecast: boolean,
  signal?: AbortSignal
): Promise<UsageSnapshot> {
  logQuery('TokenUsage', 'fetchTokenUsageData')

  const supabase = dbClient()
  const useRpc = process.env.NEXT_PUBLIC_ENABLE_TOKEN_USAGE_RPC !== 'false'
  const normalizedGuild = normalizeGuildIdentifier(guildCode)
  const desktop = process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop'

  const currentSeasonNum = Number.parseInt(season, 10)

  if (!normalizedGuild || Number.isNaN(currentSeasonNum)) {
    return {
      players: [],
      battleRows: [],
      historyUnavailable: false,
      availabilityUnavailable: false,
      bossDistribution: [],
      totalStats: {
        totalTokens: 0,
        maxTokens: 0,
        averageUsage: 0,
        tokensAvailableAvg: 0,
        bombsAvailableCount: 0
      },
      availabilityRows: [],
      forecast: null,
      outlook: null
    }
  }

  const past5Seasons = Array.from({ length: 5 }, (_, i) =>
    (currentSeasonNum - 1 - i).toString()
  ).filter((value) => Number(value) > 0)
  const allSeasons = [season, ...past5Seasons]
  // The forecast skips the server cache because React Query owns staleness.
  const [
    rpcRawData,
    availabilityRaw,
    allBattleData,
    forecastEnvelope,
    outlookResponse
  ] = await Promise.all([
    desktop
      ? (async () => {
          const params = new URLSearchParams({ guild: normalizedGuild, season })
          const response = await fetch(`/api/members/token-usage?${params}`, {
            signal
          })
          if (!response.ok) throw new Error('Saved token usage is unavailable')
          const rows: unknown = await response.json()
          if (!Array.isArray(rows))
            throw new Error('Saved token usage is malformed')
          return rows
        })()
      : useRpc && normalizedGuild
        ? (async () => {
            try {
              const r = await supabase.rpc('get_token_usage_for_guild', {
                p_guild_code: normalizedGuild,
                p_season: season
              })
              return r.error ? null : r.data
            } catch {
              return null
            }
          })()
        : Promise.resolve(null),

    fetchGuildTokens(normalizedGuild, season, signal).catch((error) => {
      if (desktop || isAbortError(error)) throw error
      return null
    }),

    // Via a server route so the client never reads EOT_GR_data directly.
    fetchBattleHistory(
      normalizedGuild,
      allSeasons,
      DEFAULT_RARITIES,
      signal
    ).catch((error) => {
      if (desktop || isAbortError(error)) throw error
      return null
    }),

    // per_player is scoped by the RPC's SECURITY INVOKER RLS; the officer gate is UI
    // only. Failures resolve to null so the page still renders.
    enableForecast && normalizedGuild
      ? fetchSeasonForecast(supabase, {
          guildCode: normalizedGuild,
          seasonNumber: currentSeasonNum,
          includePerPlayer: true,
          skipCache: true
        }).catch(() => null)
      : Promise.resolve(null),

    // Merged onto lap_projection so the Forecast tab matches the home outlook card.
    enableForecast && normalizedGuild
      ? fetchSeasonOutlookProjection(normalizedGuild, season, signal).catch(
          (error): SeasonOutlookRouteResponse | null => {
            if (isAbortError(error)) throw error
            return null
          }
        )
      : Promise.resolve(null)
  ])

  const outlookProjection = outlookResponse?.projection ?? null
  const outlookPaceRows = outlookResponse?.players ?? null

  throwIfAborted(signal)

  const usage = seasonUsage({
    season,
    allBattleData,
    availabilityRaw,
    rpcRawData,
    forecastEnvelope,
    outlookPaceRows
  })

  // The rotation sim owns projected finish and confidence; no-op if either is missing.
  const forecast = forecastEnvelope
    ? {
        ...forecastEnvelope,
        lap_projection:
          mergeLapProjection(
            forecastEnvelope.lap_projection ?? null,
            outlookProjection
          ) ?? undefined
      }
    : null

  return {
    ...usage,
    forecast,
    outlook: outlookProjection ?? null,
    computedAt:
      desktop && Array.isArray(rpcRawData)
        ? ((rpcRawData as Array<{ computed_at?: string }>).find(
            (row) => row.computed_at
          )?.computed_at ?? null)
        : null
  }
}

export function useTokenUsageData({
  guildCode,
  season,
  selectedRarities,
  enabled = true,
  enableForecast = false
}: UseTokenUsageDataOptions) {
  const normalizedGuild = normalizeGuildIdentifier(guildCode)
  const forecastEnabled =
    enableForecast && process.env.NEXT_PUBLIC_RUNTIME_PROFILE !== 'desktop'

  const query = useQuery({
    queryKey: [
      'tokenUsage',
      normalizedGuild,
      season,
      forecastEnabled ? 'forecast' : 'no-forecast'
    ],
    queryFn: async ({ signal }) => {
      return fetchTokenUsageData(
        normalizedGuild,
        season,
        forecastEnabled,
        signal
      )
    },
    enabled: enabled && !!normalizedGuild && !!season,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000
  })

  const scope = useMemo(
    () =>
      query.data ? scopedBattles(query.data, season, selectedRarities) : null,
    [query.data, season, selectedRarities]
  )
  return {
    players: query.data?.players ?? [],
    matchingPlayers: scope?.matchingPlayers ?? [],
    bossDistribution: scope?.bossDistribution ?? [],
    historyUnavailable: query.data?.historyUnavailable ?? false,
    availabilityUnavailable: query.data?.availabilityUnavailable ?? false,
    refreshing: query.isRefetching,
    totalStats: query.data?.totalStats ?? {
      totalTokens: 0,
      maxTokens: 0,
      averageUsage: 0,
      tokensAvailableAvg: 0,
      bombsAvailableCount: 0
    },
    availabilityRows: query.data?.availabilityRows ?? [],
    forecast: query.data?.forecast ?? (null as SeasonForecastEnvelope | null),
    outlook: query.data?.outlook ?? (null as SeasonOutlookProjection | null),
    loading: query.isLoading,
    error: query.error,
    computedAt: query.data?.computedAt ?? null,
    refetch: query.refetch,
    streamStatus: 'idle' as const
  }
}
