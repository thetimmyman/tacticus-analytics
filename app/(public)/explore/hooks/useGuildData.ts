import { useState, useEffect, useCallback, useRef } from 'react'
import { dbClient } from '@/app/lib/db/client'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('explore.hooks.useGuildData')
import { filterGuildsByPrivacy } from '@tacticus/app-core/explore-privacy'
import type { GuildSnapshot } from '@tacticus/app-core/database-extensions'
import { transformGuildSnapshot } from '../utils'
import type { GuildData } from '../types'

const POLL_INTERVAL_MS = 5 * 60 * 1000
const LOAD_ERROR_MESSAGE = 'Unable to load public guild snapshots right now.'

const isTestGuild = (snapshot: GuildSnapshot) => {
  const name = snapshot.guild_name?.toLowerCase() ?? ''
  return snapshot.guild_code === 'TEST' || name.includes('test')
}

const normalizeGuildSnapshot = (
  snapshot: GuildSnapshot | Record<string, unknown>
): GuildSnapshot => {
  const rawMode = (snapshot as { explore_privacy_mode?: unknown })
    .explore_privacy_mode
  const explorePrivacyMode =
    typeof rawMode === 'string'
      ? rawMode
      : Array.isArray(rawMode) &&
          rawMode.every((entry): entry is string => typeof entry === 'string')
        ? rawMode
        : null

  return {
    ...snapshot,
    explore_privacy_mode: explorePrivacyMode
  } as GuildSnapshot
}

export function useGuildData() {
  const [guilds, setGuilds] = useState<GuildData[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)

  const supabaseRef = useRef<ReturnType<typeof dbClient> | null>(null)
  const isMountedRef = useRef(true)
  const latestRequestIdRef = useRef(0)
  const missedPollWhileHiddenRef = useRef(false)
  const lastPollAtRef = useRef(0)

  if (!supabaseRef.current) {
    supabaseRef.current = dbClient()
  }

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      latestRequestIdRef.current += 1
    }
  }, [])

  const fetchGuildData = useCallback(async (options?: { manual?: boolean }) => {
    const supabaseClient = supabaseRef.current
    if (!supabaseClient) return

    const requestId = ++latestRequestIdRef.current
    missedPollWhileHiddenRef.current = false
    lastPollAtRef.current = Date.now()

    setLoading(true)
    if (options?.manual) {
      setRefreshing(true)
    }

    try {
      logger.debug('Fetching guild data from public_guild_snapshots_explore...')

      // Privacy-enforcing view, never the base table: redaction happens server-side.
      const [snapshotResult, tagResult] = await Promise.all([
        supabaseClient
          .from('public_guild_snapshots_explore')
          .select('*')
          .order('rank', { ascending: true, nullsFirst: false })
          .limit(500),
        supabaseClient.from('guild_config').select('guild_code, guild_tag')
      ])

      if (!isMountedRef.current || requestId !== latestRequestIdRef.current) {
        return
      }

      const { data: snapshotData, error: snapshotError } = snapshotResult
      if (snapshotError || !Array.isArray(snapshotData)) {
        logger.error(
          { err: snapshotError ?? null },
          'Could not load public guild snapshots'
        )
        setError(LOAD_ERROR_MESSAGE)
        return
      }

      const tagByCode = new Map<string, string | null>(
        (tagResult.data ?? []).map(
          (row: { guild_code: string; guild_tag: string | null }) => [
            row.guild_code,
            row.guild_tag
          ]
        )
      )

      const publicGuilds = snapshotData
        .map(normalizeGuildSnapshot)
        .filter((snapshot) => !isTestGuild(snapshot))
        .map((snapshot) => ({
          ...transformGuildSnapshot(snapshot),
          guild_tag: tagByCode.get(snapshot.guild_code) ?? null
        }))

      const guildMap = new Map<string, GuildData>()
      publicGuilds.forEach((g) => guildMap.set(g.guild_code, g))

      const mergedData = Array.from(guildMap.values())
      const filteredData = filterGuildsByPrivacy(mergedData)

      if (!isMountedRef.current || requestId !== latestRequestIdRef.current) {
        return
      }

      if (snapshotData.length === 0) {
        logger.debug(
          'Public guild snapshot query returned zero rows (cron owns refresh)'
        )
      } else {
        logger.debug(`Loaded ${mergedData.length} public guilds`)
      }

      setGuilds(filteredData as GuildData[])
      setError(null)
      setLastRefreshed(new Date())
    } catch (err) {
      logger.error({ err }, 'Error in fetchGuildData:')
      if (!isMountedRef.current || requestId !== latestRequestIdRef.current) {
        return
      }
      setError(LOAD_ERROR_MESSAGE)
    } finally {
      if (isMountedRef.current && requestId === latestRequestIdRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    void fetchGuildData()
  }, [fetchGuildData])

  // Polling, not Realtime: the WebSocket handshake cookies can exceed Kong's header limit.
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        missedPollWhileHiddenRef.current = true
        return
      }
      void fetchGuildData()
    }, POLL_INTERVAL_MS)

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return
      const staleWhileHidden =
        Date.now() - lastPollAtRef.current >= POLL_INTERVAL_MS
      if (missedPollWhileHiddenRef.current || staleWhileHidden) {
        missedPollWhileHiddenRef.current = false
        void fetchGuildData()
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }

    return () => {
      clearInterval(intervalId)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }
  }, [fetchGuildData])

  const handleManualRefresh = useCallback(async () => {
    await fetchGuildData({ manual: true })
  }, [fetchGuildData])

  return {
    guilds,
    loading,
    refreshing,
    error,
    lastRefreshed,
    handleManualRefresh
  }
}
