'use client'

import { useEffect, useMemo, useState } from 'react'
import type { SeasonTokenStats } from '@tacticus/app-core/tokens.types'
import { dbClient } from '@/app/lib/db/client'
import { recordCalculationMetric } from '@/app/lib/calculations/metrics'
import {
  getClusterHistoricalRankingsRPC,
  getClusterOverallLeaderboardRPC,
  type HistoricalRankingRow
} from '@/app/lib/calculations/experimental/cluster-overall-leaderboard'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { GUILD_DISPLAY_COMPACT } from '@/app/lib/guild-config-selects'
import { createComponentLogger } from '@/app/lib/logging/client'
import type { UserDataContext } from '@/app/lib/utils/data-access'
import { attachHistoricalRankings, mapClusterLeaderboardRows } from './model'
import type { PlayerStats } from './types'

const logger = createComponentLogger(
  'leaderboards.components.OverallLeaderboard'
)

interface UseOverallLeaderboardDataOptions {
  season: string
  userGuild: string
  context: UserDataContext
  contextLoading: boolean
  onPlayersLoaded: () => void
}

function useGuildLabels(uniqueGuilds: string[]) {
  const [guildLabels, setGuildLabels] = useState<Record<string, string>>({})

  useEffect(() => {
    if (uniqueGuilds.length === 0) {
      setGuildLabels({})
      return
    }

    let isMounted = true
    const fallbackLabels = Object.fromEntries(
      uniqueGuilds.map((guild) => [guild, formatGuildDisplayLabel(null, guild)])
    )

    const loadGuildLabels = async () => {
      try {
        const { data } = await dbClient()
          .from('guild_config')
          .select(GUILD_DISPLAY_COMPACT)
          .in('guild_code', uniqueGuilds)
        if (!isMounted) return

        const nextLabels = { ...fallbackLabels }
        ;(data ?? []).forEach((guild) => {
          if (guild.guild_code) {
            nextLabels[guild.guild_code] = formatGuildDisplayLabel(
              guild,
              guild.guild_code
            )
          }
        })
        setGuildLabels(nextLabels)
      } catch {
        if (isMounted) setGuildLabels(fallbackLabels)
      }
    }

    void loadGuildLabels()
    return () => {
      isMounted = false
    }
  }, [uniqueGuilds])

  return guildLabels
}

interface BoardResult {
  scope: string
  players: PlayerStats[]
  historyUnavailable: boolean
  failed: boolean
}
const noPlayers: PlayerStats[] = []

export function useOverallLeaderboardData({
  season,
  userGuild,
  context,
  contextLoading,
  onPlayersLoaded
}: UseOverallLeaderboardDataOptions) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<BoardResult | null>(null)
  const [stats, setStats] = useState<{
    scope: string
    data: SeasonTokenStats[]
  } | null>(null)
  const { accessLevel, clusterCode, guildCode } = context
  const allowed = !contextLoading && accessLevel !== 'none' && !!season
  const scope = JSON.stringify([
    season,
    userGuild,
    accessLevel,
    clusterCode,
    guildCode,
    attempt,
    allowed
  ])
  const active = allowed && result?.scope === scope ? result : null
  const players = active?.players ?? noPlayers
  const rpcTokenStats = allowed && stats?.scope === scope ? stats.data : null

  useEffect(() => {
    if (!allowed) return
    let cancelled = false
    async function loadPlayerStats() {
      const start = performance.now()
      const supabase = dbClient()
      let playerArray: PlayerStats[]
      try {
        const rows = await getClusterOverallLeaderboardRPC(supabase, {
          Season: season,
          clusterCode: clusterCode ?? undefined
        })
        if (cancelled) return
        playerArray = mapClusterLeaderboardRows(rows)
      } catch (rpcError) {
        if (cancelled) return
        logger.error(
          { err: rpcError },
          'Cluster overall leaderboard RPC failed'
        )
        setResult({
          scope,
          players: [],
          failed: true,
          historyUnavailable: false
        })
        return
      }
      const currentSeason = Number(season)
      let historicalRows: HistoricalRankingRow[] = []
      let historyUnavailable = false
      if (playerArray.length && Number.isInteger(currentSeason)) {
        try {
          historicalRows = await getClusterHistoricalRankingsRPC(supabase, {
            seasons: Array.from({ length: 5 }, (_, i) =>
              String(currentSeason - i - 1)
            ),
            clusterCode: clusterCode ?? undefined
          })
        } catch (histErr) {
          if (cancelled) return
          logger.warn(
            { histErr },
            'Historical rankings RPC failed, skipping history'
          )
          historyUnavailable = true
        }
      }
      if (cancelled) return
      setResult({
        scope,
        players: attachHistoricalRankings(
          playerArray,
          historicalRows,
          currentSeason
        ),
        failed: false,
        historyUnavailable
      })
      onPlayersLoaded()
      recordCalculationMetric({
        id: 'cluster_overall_leaderboard',
        strategy: 'composite',
        durationMs: performance.now() - start,
        success: true,
        source: 'rpc',
        filterCount: playerArray.length
      })
    }
    void loadPlayerStats().catch((err) => {
      if (cancelled) return
      setResult({ scope, players: [], failed: true, historyUnavailable: false })
      recordCalculationMetric({
        id: 'cluster_overall_leaderboard',
        strategy: 'composite',
        durationMs: 0,
        success: false,
        errorName: err instanceof Error ? err.name : 'UnknownError',
        source: 'rpc',
        filterCount: 0
      })
      logger.error({ err }, 'Error loading cluster player stats:')
    })
    return () => {
      cancelled = true
    }
  }, [scope, allowed, season, clusterCode, onPlayersLoaded])

  useEffect(() => {
    if (!allowed || !userGuild || !Number.isInteger(Number(season))) return
    let cancelled = false
    async function loadTokens() {
      const { data, error } = await dbClient().rpc('get_season_token_stats', {
        p_guild_code: userGuild,
        p_season: Number(season),
        p_include_cluster: true
      })
      if (cancelled) return
      if (error) throw error
      if (Array.isArray(data) && data.length)
        setStats({ scope, data: data as SeasonTokenStats[] })
    }
    void loadTokens().catch((error) => {
      if (!cancelled)
        logger.warn(
          { error },
          'Token stats RPC failed, falling back to battle-count proxy'
        )
    })
    return () => {
      cancelled = true
    }
  }, [scope, allowed, season, userGuild])

  const uniqueGuilds = useMemo(
    () => Array.from(new Set(players.map((player) => player.Guild))).sort(),
    [players]
  )
  const guildLabels = useGuildLabels(uniqueGuilds)
  return {
    players,
    loading: contextLoading || (allowed && !active),
    failed: active?.failed ?? false,
    historyUnavailable: active?.historyUnavailable ?? false,
    retry: () => setAttempt((n) => n + 1),
    rpcTokenStats,
    uniqueGuilds,
    guildLabels
  }
}
