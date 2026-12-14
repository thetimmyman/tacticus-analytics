'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { Panel } from '@tacticus/ui-kit/Panel'
import { Button } from '@tacticus/ui-kit'
// Chrome icons only; per-token icons are datamine sprites.
import { Zap, Key, AlertCircle, RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { extractErrorMessage } from '@/app/lib/utils/error-message'

interface TokenStatus {
  current: number
  max: number
  nextInSeconds: number | null
}

interface TokenAvailabilityProps {
  guildRaidTokens?: TokenStatus
  bombTokens?: TokenStatus
  hasPlayerApiKey?: boolean
  /** Reports the live raid count and bomb status (authoritative, not a snapshot). */
  onLiveTokens?: (guildRaid: TokenStatus, bomb?: TokenStatus | null) => void
}

export default function TokenAvailability({
  guildRaidTokens,
  bombTokens,
  hasPlayerApiKey = false,
  onLiveTokens
}: TokenAvailabilityProps) {
  const hasMounted = useHasMounted()
  const router = useRouter()
  const [tokenData, setTokenData] = useState<{
    arena?: TokenStatus
    guildRaid?: TokenStatus
    onslaught?: TokenStatus
    salvageRun?: TokenStatus
    expedition?: TokenStatus
    bomb?: TokenStatus
  }>({
    guildRaid: guildRaidTokens,
    bomb: bombTokens
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastSync, setLastSync] = useState<Date | null>(null)
  const [tick, setTick] = useState(0)
  const syncTimeRef = useRef<number>(Date.now())

  useEffect(() => {
    if (guildRaidTokens) {
      setTokenData((prev) => ({
        ...prev,
        guildRaid: guildRaidTokens
      }))
    }
    if (bombTokens) {
      setTokenData((prev) => ({
        ...prev,
        bomb: bombTokens
      }))
    }
  }, [guildRaidTokens, bombTokens])

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(interval)
  }, [])

  const getAdjustedSeconds = useCallback(
    (originalSeconds: number | null): number | null => {
      if (originalSeconds === null) return null
      const elapsed = Math.floor((Date.now() - syncTimeRef.current) / 1000)
      return Math.max(0, originalSeconds - elapsed)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick]
  )

  const formatTime = useCallback((seconds: number): string => {
    // HH:MM, rounded up so the last minute reads 00:01, not 00:00.
    if (seconds <= 0) return '00:00'

    const totalMinutes = Math.ceil(seconds / 60)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60

    return `${hours.toString().padStart(2, '0')}:${minutes
      .toString()
      .padStart(2, '0')}`
  }, [])

  const fetchTokenData = useCallback(async () => {
    if (!hasPlayerApiKey) {
      return
    }

    try {
      setLoading(true)
      setError(null)

      const response = await fetch('/api/player-api-key/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: 'Unknown error' }))
        const errorMessage = extractErrorMessage(
          errorData,
          `HTTP ${response.status}: Failed to connect to Player API`
        )
        throw new Error(errorMessage)
      }

      const data = await response.json()

      if (data.tokenInfo) {
        const tokenInfo = data.tokenInfo
        setTokenData((prev) => ({
          ...prev,
          guildRaid: {
            current: tokenInfo.tokensAvailable || 0,
            max: 3,
            nextInSeconds:
              typeof tokenInfo.nextTokenSeconds === 'number' &&
              Number.isFinite(tokenInfo.nextTokenSeconds)
                ? tokenInfo.nextTokenSeconds
                : null
          },
          arena:
            tokenInfo.arenaTokens !== undefined
              ? {
                  current: tokenInfo.arenaTokens,
                  max: 15,
                  nextInSeconds: tokenInfo.nextArenaTokenSeconds || null
                }
              : undefined,
          onslaught:
            tokenInfo.onslaughtTokens !== undefined
              ? {
                  current: tokenInfo.onslaughtTokens,
                  max: 3,
                  nextInSeconds: tokenInfo.nextOnslaughtTokenSeconds || null
                }
              : undefined,
          salvageRun:
            tokenInfo.salvageTokens !== undefined
              ? {
                  current: tokenInfo.salvageTokens,
                  max: 2,
                  nextInSeconds: tokenInfo.nextSalvageTokenSeconds || null
                }
              : undefined,
          expedition:
            tokenInfo.expeditionTokens !== undefined
              ? {
                  current: tokenInfo.expeditionTokens,
                  max: 2,
                  nextInSeconds: tokenInfo.nextExpeditionTokenSeconds || null
                }
              : undefined,
          bomb:
            tokenInfo.bombsAvailable !== undefined
              ? {
                  current: tokenInfo.bombsAvailable || 0,
                  max: 1,
                  nextInSeconds: tokenInfo.nextBombSeconds || null
                }
              : prev.bomb
        }))
        syncTimeRef.current = Date.now()
        setLastSync(new Date())
        // Live count (regen applied) for the briefing next-move.
        onLiveTokens?.(
          {
            current: tokenInfo.tokensAvailable || 0,
            max: 3,
            nextInSeconds:
              typeof tokenInfo.nextTokenSeconds === 'number' &&
              Number.isFinite(tokenInfo.nextTokenSeconds)
                ? tokenInfo.nextTokenSeconds
                : null
          },
          tokenInfo.bombsAvailable !== undefined
            ? {
                current: tokenInfo.bombsAvailable || 0,
                max: 1,
                nextInSeconds: tokenInfo.nextBombSeconds || null
              }
            : null
        )
      } else {
        throw new Error('No token data received from API')
      }
    } catch (fetchError) {
      const errorMessage =
        fetchError instanceof Error
          ? fetchError.message
          : 'Failed to connect to Player API endpoint'
      setError(errorMessage)
    } finally {
      setLoading(false)
    }
  }, [hasPlayerApiKey, onLiveTokens])

  useEffect(() => {
    if (hasPlayerApiKey) {
      fetchTokenData()
    }
  }, [hasPlayerApiKey, fetchTokenData])

  // Vendored datamine sprites (scripts/datamine/download-local-sprites.sh); never hot-link.
  const tokenItems = [
    {
      key: 'guild-raid',
      label: 'Guild Raid',
      img: '/images/tokens/ui_icon_resource_token_battle_guildboss.png',
      data: tokenData.guildRaid
    },
    {
      key: 'arena',
      label: 'Arena',
      img: '/images/tokens/ui_icon_resource_token_battle_pvp.png',
      data: tokenData.arena
    },
    {
      key: 'onslaught',
      label: 'Onslaught',
      img: '/images/tokens/ui_icon_resource_token_battle_waves.png',
      data: tokenData.onslaught
    },
    {
      key: 'salvage',
      label: 'Salvage Run',
      img: '/images/tokens/ui_icon_resource_salvage.png',
      data: tokenData.salvageRun
    },
    // Expedition tokens are hidden until the feature is live.
    {
      key: 'bomb',
      label: 'Bomb',
      img: '/images/tokens/ui_icon_bomb.png',
      data: tokenData.bomb
    }
  ].filter((item) => item.data !== undefined)

  if (!hasPlayerApiKey) {
    return (
      <Panel aria-label="Token Availability">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-secondary-wh40k">
            <Key className="size-4 shrink-0" aria-hidden="true" />
            Connect your Player API key to view live token availability.
          </p>
          <Button
            className="min-h-11"
            variant="outline"
            onClick={() => router.push('/api-keys')}
          >
            Add API Key
          </Button>
        </div>
      </Panel>
    )
  }

  return (
    <Panel aria-label="Token Availability" flush>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-(--card-border) bg-(--surface-well) px-(--kit-pad) py-1.5">
        <h2 className="flex items-center gap-1.5 font-mono text-micro font-semibold uppercase tracking-[0.09em] text-primary-wh40k">
          <Zap className="size-3.5" aria-hidden="true" /> Token Availability
        </h2>
        {lastSync && (
          <span className="font-mono text-micro tabular-nums text-secondary-wh40k">
            {error ? 'Last successful sync: ' : 'Last synced: '}
            {hasMounted ? lastSync.toLocaleTimeString() : '—'}
          </span>
        )}
        {loading && tokenItems.length > 0 && (
          <span
            role="status"
            className="font-mono text-micro text-secondary-wh40k"
          >
            Refreshing…
          </span>
        )}
      </div>
      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-(--kit-pad)">
          <div
            role="alert"
            className="flex min-w-0 items-center gap-2 wrap-anywhere text-sm text-primary-wh40k"
          >
            <AlertCircle
              className="size-4 shrink-0 text-(--danger)"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
          <Button
            className="flex min-h-11 items-center gap-2"
            variant="outline"
            onClick={fetchTokenData}
            disabled={loading}
          >
            <RefreshCw aria-hidden="true" className="size-4" /> Retry
          </Button>
        </div>
      ) : tokenItems.length === 0 ? (
        <p role="status" className="p-(--kit-pad) text-sm text-secondary-wh40k">
          Loading token counts…
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-(--kit-pad) py-2.5 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
          {tokenItems.map(({ key, data, label, img }) => {
            if (!data) return null
            const remaining = getAdjustedSeconds(data.nextInSeconds)
            const full = data.current === data.max
            const ratio =
              data.max > 0 ? Math.min(100, (data.current / data.max) * 100) : 0
            return (
              <li key={key} className="flex min-w-0 items-center gap-2">
                <img
                  src={img}
                  alt=""
                  width={28}
                  height={28}
                  loading="eager"
                  decoding="async"
                  className="size-6 shrink-0 object-contain sm:size-7"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-baseline justify-between gap-1.5">
                    <span className="truncate font-mono text-micro font-semibold uppercase tracking-[0.05em] text-secondary-wh40k">
                      {label}
                    </span>
                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-primary-wh40k">{`${data.current}/${data.max}`}</span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-1 w-full overflow-hidden rounded-full bg-(--surface-well)"
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${ratio}%`,
                        backgroundColor: full
                          ? 'var(--warning)'
                          : 'var(--primary)'
                      }}
                    />
                  </div>
                  <div className="font-mono text-micro leading-none tabular-nums text-secondary-wh40k">
                    {full ? (
                      <span key="full" className="font-semibold">
                        Full
                      </span>
                    ) : remaining !== null && remaining > 0 ? (
                      <span key="next">
                        <span className="sr-only">
                          Next refill in hours and minutes{' '}
                        </span>
                        <span>{formatTime(remaining)}</span>
                      </span>
                    ) : (
                      <span key="ready">{'\u00A0'}</span>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
