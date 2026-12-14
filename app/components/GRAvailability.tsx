'use client'

import { useState, useEffect, useId, useMemo, useCallback } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { AlertCircle, ChevronDown, ChevronUp } from 'lucide-react'
import { Skeleton } from '@tacticus/ui-kit/loading'
import { useToast } from '@/app/hooks/useToast'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'
import { LinkifiedText } from '@/app/components/ui/LinkifiedText'
import type { GRAvailabilityProps } from '@/app/components/gr-availability/types'
import {
  createAvailabilityKey,
  createSeededAvailability
} from '@/app/components/gr-availability/parse'
import { AvailabilityHeader } from '@/app/components/gr-availability/AvailabilityHeader'
import { AvailabilitySummary } from '@/app/components/gr-availability/AvailabilitySummary'
import { AvailabilityTable } from '@/app/components/gr-availability/AvailabilityTable'
import { ApiKeyPanel } from '@/app/components/gr-availability/ApiKeyPanel'
import { useAvailabilityExport } from '@/app/components/gr-availability/useAvailabilityExport'
import { usePlayerApiKeyManagement } from '@/app/components/gr-availability/usePlayerApiKeyManagement'
import { useAvailabilityData } from '@/app/components/gr-availability/useAvailabilityData'

// A new scope owns a new set of controls and requests. Late replies
// cannot move another guild's players into the current report.
export default function GRAvailability(props: GRAvailabilityProps) {
  return (
    <Availability
      key={createAvailabilityKey(
        normalizeGuildIdentifier(props.guildCode),
        props.season
      )}
      {...props}
    />
  )
}
function Availability({
  guildCode,
  season,
  initialTokenRows,
  refreshAvailability,
  availabilityUnavailable
}: GRAvailabilityProps) {
  const hasMounted = useHasMounted()
  const { toast } = useToast()
  const normalizedGuildCode = useMemo(
    () => normalizeGuildIdentifier(guildCode),
    [guildCode]
  )
  const availabilityKey = useMemo(
    () => createAvailabilityKey(normalizedGuildCode, season),
    [normalizedGuildCode, season]
  )
  const seededAvailability = useMemo(
    () =>
      createSeededAvailability(initialTokenRows, normalizedGuildCode, season),
    [initialTokenRows, normalizedGuildCode, season]
  )
  const [showDetails, setShowDetails] = useState(false)
  const id = useId()
  const {
    players,
    playersWithApiKeys,
    loading,
    error,
    setError,
    syncing,
    syncStatus,
    fetchAvailability,
    syncGuildData,
    totalTokensAvailable,
    totalBombsAvailable,
    cappedPlayers,
    sortedPlayers
  } = useAvailabilityData({
    guildCode: normalizedGuildCode,
    season,
    availabilityKey,
    seededAvailability,
    refreshAvailability,
    toast
  })

  const clearAvailabilityError = useCallback(() => setError(null), [setError])
  const connection = usePlayerApiKeyManagement({
    toast,
    refreshAvailability: fetchAvailability,
    clearAvailabilityError
  })
  const { autoRefresh, checkApiKey } = connection
  useEffect(() => {
    void checkApiKey()
  }, [checkApiKey])
  useEffect(() => {
    if (!autoRefresh) return
    const interval = setInterval(() => {
      void syncGuildData()
    }, 60000)
    return () => clearInterval(interval)
  }, [autoRefresh, syncGuildData])
  const tools = useAvailabilityExport({
    guildCode: normalizedGuildCode,
    season,
    players: sortedPlayers,
    totalTokensAvailable,
    totalBombsAvailable,
    cappedPlayers
  })
  const readError =
    error ||
    (availabilityUnavailable
      ? 'Current availability could not be loaded.'
      : null)
  const failedRows =
    refreshAvailability && initialTokenRows?.length && !seededAvailability
  return (
    <section
      aria-labelledby={id + '-title'}
      className="min-w-0 space-y-(--kit-gap) rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k"
    >
      <AvailabilityHeader
        guild={normalizedGuildCode}
        season={season}
        loading={loading}
        count={players.length}
        syncing={syncing}
        syncGuildData={syncGuildData}
        tools={tools}
        titleId={id + '-title'}
      />
      <AvailabilitySummary
        exportStatus={tools.exportStatus}
        syncStatus={syncStatus}
        players={players}
        totalTokensAvailable={totalTokensAvailable}
        totalBombsAvailable={totalBombsAvailable}
        cappedPlayers={cappedPlayers}
        playersWithApiKeys={playersWithApiKeys}
      />
      {loading && (
        <div role="status" className="text-sm text-secondary-wh40k">
          Refreshing availability…
          {!players.length && <Skeleton className="mt-2 h-16" />}
        </div>
      )}
      {readError || failedRows ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-(--card-border) p-2 text-sm">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          <div role="alert" className="min-w-0 flex-1 basis-36 wrap-anywhere">
            <LinkifiedText
              text={readError || 'These readings are incomplete.'}
              linkClassName="underline hover:no-underline"
            />
            {players.length > 0 && <span> Showing previous readings.</span>}
          </div>
          {normalizedGuildCode && (
            <button
              type="button"
              className="min-h-11 rounded-lg border border-(--card-border) px-2 font-semibold hover:bg-(--hover-bg)"
              onClick={() => void fetchAvailability()}
              disabled={loading}
            >
              Retry availability
            </button>
          )}
        </div>
      ) : (
        !loading &&
        !players.length && (
          <p className="py-2 text-sm text-secondary-wh40k">
            No player data available for this season.
          </p>
        )
      )}
      {players.length > 0 && (
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) text-sm font-semibold hover:bg-(--hover-bg)"
          aria-expanded={showDetails}
          aria-controls={id}
          onClick={() => setShowDetails(!showDetails)}
        >
          {showDetails ? (
            <>
              <ChevronUp size={16} aria-hidden />
              Hide Details
            </>
          ) : (
            <>
              <ChevronDown size={16} aria-hidden />
              Show Details
            </>
          )}
        </button>
      )}
      <div id={id} hidden={!showDetails}>
        {showDetails && players.length > 0 && (
          <AvailabilityTable
            sortedPlayers={sortedPlayers}
            hasMounted={hasMounted}
            guild={normalizedGuildCode}
            season={season}
          />
        )}
      </div>
      <ApiKeyPanel connection={connection} />
    </section>
  )
}
