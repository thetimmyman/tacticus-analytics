'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createError,
  formatErrorForUser
} from '@tacticus/app-core/error-handler'

import { extractErrorMessage, getErrorMessage } from './error-helpers'
import {
  createEmptyStatus,
  cooldownSeconds,
  logger,
  parseGuildTokensResponse,
  readResponseBody,
  toPlayerAvailability
} from './parse'
import type {
  PlayerAvailability,
  SeededAvailability,
  StatusState,
  SyncStatusType
} from './types'

interface ToastApi {
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  warning: (title: string, description?: string) => void
  info: (title: string, description?: string) => void
}

interface UseAvailabilityDataOptions {
  guildCode: string
  season: string
  availabilityKey: string
  seededAvailability: SeededAvailability | null
  toast: ToastApi
  refreshAvailability?: () => Promise<void>
}

export function sortPlayersByAvailability(players: PlayerAvailability[]) {
  return [...players].sort((left, right) => {
    if (left.tokens_available !== right.tokens_available) {
      return right.tokens_available - left.tokens_available
    }
    return (
      (cooldownSeconds(left.token_cooldown || left.time_to_next_token) ??
        Number.MAX_SAFE_INTEGER) -
      (cooldownSeconds(right.token_cooldown || right.time_to_next_token) ??
        Number.MAX_SAFE_INTEGER)
    )
  })
}

export function summarizeSyncIssues(payload: {
  failedMemberDetails?: unknown
  failedMembers?: unknown
}) {
  const details: Array<{ player?: string; reason?: string }> = Array.isArray(
    payload.failedMemberDetails
  )
    ? payload.failedMemberDetails
    : []
  const members = Array.isArray(payload.failedMembers)
    ? payload.failedMembers.filter(
        (name: unknown): name is string =>
          typeof name === 'string' && name.trim().length > 0
      )
    : []
  const issues = details
    .filter((detail) => detail.player)
    .map((detail) =>
      detail.reason ? `${detail.player}: ${detail.reason}` : detail.player!
    )
  const source = issues.length > 0 ? issues : members
  const preview = source.slice(0, 4)
  const remaining = source.length - preview.length
  return preview.length > 0
    ? `${preview.join(', ')}${remaining > 0 ? `, +${remaining} more` : ''}`
    : ''
}

const NO_PLAYERS: PlayerAvailability[] = []

export function useAvailabilityData({
  guildCode,
  season,
  availabilityKey,
  seededAvailability,
  refreshAvailability,
  toast
}: UseAvailabilityDataOptions) {
  const request = useRef(0)
  const pendingSync = useRef(false)
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [loadedPlayers, setPlayers] = useState<PlayerAvailability[]>(
    () => seededAvailability?.players ?? []
  )
  const players = refreshAvailability
    ? (seededAvailability?.players ?? NO_PLAYERS)
    : loadedPlayers
  const playersWithApiKeys = new Set(
    players.filter((p) => p.has_api_key).map((p) => p.player_id)
  )
  const [loading, setLoading] = useState(
    () => !seededAvailability && !refreshAvailability
  )
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncStatus, setSyncStatus] =
    useState<StatusState<SyncStatusType>>(createEmptyStatus<SyncStatusType>())

  const fetchAvailability = useCallback(async () => {
    if (!guildCode) {
      setPlayers([])
      setError('Guild code is required to load availability data')
      setLoading(false)
      return
    }

    const id = ++request.current
    try {
      setLoading(true)
      setError(null)
      if (refreshAvailability) {
        await refreshAvailability()
        return
      }
      const response = await fetch(
        `/api/guild-tokens?guild=${encodeURIComponent(guildCode)}&season=${season}`
      )
      const parsedBody = await readResponseBody(response)
      if (id !== request.current) return
      if (!response.ok) {
        const fallback =
          response.status === 401
            ? 'Authentication required to view guild tokens'
            : response.status === 403
              ? 'You need officer or leader permissions for this guild'
              : 'Failed to fetch token data'
        throw new Error(extractErrorMessage(parsedBody, fallback))
      }

      const result = parseGuildTokensResponse(parsedBody)
      setPlayers(result.players.map(toPlayerAvailability))
    } catch (caught) {
      if (id !== request.current) return
      if (refreshAvailability) {
        setError(
          'Could not update availability. Retry to check the latest balances.'
        )
        return
      }
      logger.error({ err: caught }, 'Error fetching availability:')
      const message =
        caught instanceof Error && caught.message
          ? caught.message
          : 'Failed to load token availability data'
      setError(
        formatErrorForUser(
          createError(
            'TOKEN_DATA_LOAD_FAILED',
            message,
            {
              component: 'GRAvailability',
              action: 'fetch_availability',
              guildCode
            },
            caught
          )
        ).displayMessage
      )
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [guildCode, season, refreshAvailability])

  const syncGuildData = useCallback(async () => {
    if (pendingSync.current) return
    if (statusTimer.current !== null) clearTimeout(statusTimer.current)
    setSyncing(true)
    setSyncStatus({
      type: 'info',
      message: 'Syncing all guild members with API keys...'
    })
    if (!guildCode) {
      setSyncStatus({
        type: 'error',
        message: 'Guild code missing. Unable to sync guild data.'
      })
      setSyncing(false)
      return
    }

    pendingSync.current = true
    try {
      const response = await fetch('/api/guild-tokens/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild: guildCode })
      })
      const data = await response.json()
      if (!response.ok) {
        const notice = data?.error?.message
        // Nothing failed: the server says when requests resume.
        if (data?.error?.metadata?.resetPause === true && notice) {
          setSyncStatus({ type: 'info', message: notice })
          toast.info('Sync paused', notice)
        } else {
          const message = `Guild sync failed: ${getErrorMessage(data, 'Unable to sync guild data')}`
          setSyncStatus({ type: 'error', message })
          toast.error('Sync Failed', message)
        }
        statusTimer.current = setTimeout(
          () => setSyncStatus(createEmptyStatus()),
          8000
        )
        return
      }

      const hasFailures =
        typeof data.failedCount === 'number' && data.failedCount > 0
      let message = data.message || 'Guild sync completed'
      if (data.fromCache) message += ` (cached ${data.cacheAge}s ago)`
      const issues = summarizeSyncIssues(data)
      const description = `${message}${issues && !message.includes(issues) ? ` — ${issues}` : ''}`
      setSyncStatus({ type: hasFailures ? 'warning' : 'success', message })
      if (hasFailures) {
        toast.warning('Sync completed with issues', description)
      } else {
        toast.success('Guild Sync Complete', description)
      }
      await fetchAvailability()
      statusTimer.current = setTimeout(
        () => setSyncStatus(createEmptyStatus()),
        5000
      )
    } catch (caught) {
      logger.error({ err: caught }, 'Guild sync error:')
      const message = 'Network error - Unable to connect to sync service'
      setSyncStatus({ type: 'error', message })
      toast.error('Connection Error', message)
      statusTimer.current = setTimeout(
        () => setSyncStatus(createEmptyStatus()),
        8000
      )
    } finally {
      pendingSync.current = false
      setSyncing(false)
    }
  }, [fetchAvailability, guildCode, toast])

  useEffect(() => {
    if (refreshAvailability) {
      if (seededAvailability) setError(null)
      return
    }
    if (seededAvailability?.key === availabilityKey) {
      request.current++
      setPlayers(seededAvailability.players)
      setError(null)
      setLoading(false)
    } else void fetchAvailability()
  }, [
    availabilityKey,
    fetchAvailability,
    refreshAvailability,
    seededAvailability
  ])
  useEffect(
    () => () => {
      if (statusTimer.current !== null) clearTimeout(statusTimer.current)
    },
    []
  )

  const summary = useMemo(
    () => ({
      totalTokensAvailable: players.reduce(
        (total, player) => total + player.tokens_available,
        0
      ),
      totalBombsAvailable: players.reduce(
        (total, player) => total + player.bombs_available,
        0
      ),
      cappedPlayers: players.filter((player) => player.tokens_available >= 3)
        .length,
      sortedPlayers: sortPlayersByAvailability(players)
    }),
    [players]
  )

  return {
    players,
    playersWithApiKeys,
    loading,
    error,
    setError,
    syncing,
    syncStatus,
    fetchAvailability,
    syncGuildData,
    ...summary
  }
}
