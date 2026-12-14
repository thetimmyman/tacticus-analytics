import { useState, useEffect, useCallback, useRef } from 'react'
import { dbClient } from '@/app/lib/db/client'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('explore.hooks.useGuildData')
import { readDirectory } from '../public-snapshots'
import type { GuildData } from '../types'

const POLL_INTERVAL_MS = 5 * 60 * 1000
const LOAD_ERROR_MESSAGE = 'Unable to load public guild snapshots right now.'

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

      const cards = await readDirectory(supabaseClient)
      if (!isMountedRef.current || requestId !== latestRequestIdRef.current)
        return
      setGuilds(cards)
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
