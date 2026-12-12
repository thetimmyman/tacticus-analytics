'use client'

import { useState, useEffect, useRef } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import {
  Wifi,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Loader2,
  X
} from 'lucide-react'
import { useGuildCode } from '@/app/hooks/useClusterContext'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.ui.SyncStatusPanel')
import { useToast } from '@/app/hooks/useToast'
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import { CORNER_STACK_SYNC_SLOT_CLASS } from '@/app/components/ui/corner-stack'
import { useCornerDock } from '@/app/providers/CornerDockContext'
import {
  useSyncFeedFreshness,
  worstStatus
} from '@/app/lib/hooks/useSyncFeedFreshness'
import type { SyncFeedStatus } from '@/app/lib/sync/feed-freshness'

const FEED_STATUS_CLASS: Record<SyncFeedStatus, string> = {
  current: 'text-(--success)',
  late: 'text-(--warning)',
  overdue: 'text-(--danger)',
  never: 'text-(--danger)'
}

/**
 * Claims come only from the server's per-feed success clock or a sync this
 * session attempted; never infer health from an attempt timestamp.
 */
interface SystemStatus {
  online: boolean
  syncing: boolean
  /** This session's manual sync outcome. `null` (not tried) is not "healthy". */
  lastAttempt: { ok: boolean; at: Date } | null
}

interface SyncStatusPanelProps {
  /** Render only the status/sync body inline, for the Tech Priest dock. */
  embedded?: boolean
}

export function SyncStatusPanel({
  embedded = false
}: SyncStatusPanelProps = {}) {
  const { toast } = useToast()
  const { dockActive } = useCornerDock()
  const [status, setStatus] = useState<SystemStatus>({
    online: true,
    syncing: false,
    lastAttempt: null
  })
  const [isExpanded, setIsExpanded] = useState(false)
  const panelToggle = useRef<HTMLButtonElement>(null)
  const focusAfterToggle = useRef(false)
  const togglePanel = () => {
    focusAfterToggle.current = true
    setIsExpanded((previous) => !previous)
  }

  // Only move focus after a deliberate open or close, never on mount or poll.
  useEffect(() => {
    if (focusAfterToggle.current) {
      panelToggle.current?.focus({ preventScroll: true })
      focusAfterToggle.current = false
    }
  }, [isExpanded])

  const mounted = useHasMounted()
  const [manualSyncing, setManualSyncing] = useState(false)
  const [syncCooldown, setSyncCooldown] = useState(false)
  const guildCode = useGuildCode() || null
  const { readings: feedReadings, loaded: feedLoaded } =
    useSyncFeedFreshness(mounted)
  const feedAlarm = worstStatus(feedReadings)
  const feedStopped = feedAlarm === 'overdue' || feedAlarm === 'never'
  const lastSyncFailed = status.lastAttempt?.ok === false
  // Shown only while this session's own successful run is still in cooldown.
  const justSyncedOk = status.lastAttempt?.ok === true && syncCooldown

  // Connectivity only; feed freshness comes from useSyncFeedFreshness. Do not read
  // `guild_sync_status` in the browser.
  useEffect(() => {
    setStatus((prev) => ({ ...prev, online: navigator.onLine }))

    const handleOnline = () => setStatus((prev) => ({ ...prev, online: true }))
    const handleOffline = () =>
      setStatus((prev) => ({ ...prev, online: false }))

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const getStatusColor = () => {
    if (!status.online) return 'text-(--danger)'
    if (status.syncing) return 'text-(--warning)'
    if (feedStopped) return 'text-(--danger)'
    if (lastSyncFailed || feedAlarm === 'late') return 'text-(--warning)'
    if (feedAlarm === 'current') return 'text-(--success)'
    return 'text-secondary-wh40k'
  }

  const getMainIcon = () => {
    if (!status.online)
      return <WifiOff className="w-3 h-3" aria-hidden="true" />
    if (status.syncing)
      return <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
    if (feedAlarm === 'current' && !lastSyncFailed)
      return <CheckCircle className="w-3 h-3" aria-hidden="true" />
    if (!feedLoaded) return <Wifi className="w-3 h-3" aria-hidden="true" />
    return <AlertTriangle className="w-3 h-3" aria-hidden="true" />
  }

  /** The worst true statement wins; never report healthy off an attempt timestamp. */
  const getStatusMessage = () => {
    if (!status.online) return 'Disconnected'
    if (status.syncing) return 'Syncing'
    // A stopped feed outranks a failed button press.
    if (feedAlarm === 'never') return 'No data yet'
    if (feedAlarm === 'overdue') return 'Updates stopped'
    if (lastSyncFailed) return 'Sync failed'
    if (feedAlarm === 'late') return 'Updates delayed'
    if (feedAlarm === 'current') return 'Up to date'
    return 'Checking for updates'
  }

  /**
   * Raw per-feed ages, deliberately not banded: each feed is judged against its
   * own cadence and "5 days" must not look like "31 minutes".
   */
  const feedFreshnessBlock = feedReadings.length > 0 && (
    <div className="col-span-2 space-y-1 border-t border-(--card-border) pt-2">
      {feedReadings.map((feed) => (
        <div
          key={feed.key}
          className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs"
        >
          <span className="text-secondary-wh40k">{feed.label}</span>
          <span className="flex flex-wrap items-baseline gap-1">
            <span className={FEED_STATUS_CLASS[feed.status]}>
              {feed.ageLabel}
            </span>
            <span className="text-secondary-wh40k">({feed.cadenceLabel})</span>
          </span>
        </div>
      ))}
    </div>
  )

  const handleManualSync = async () => {
    if (!guildCode) {
      toast.error('Sync Failed', 'Unable to determine your guild')
      return
    }

    setManualSyncing(true)
    setStatus((prev) => ({ ...prev, syncing: true }))

    try {
      const response = await fetch('/api/guild/trigger-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          guild_code: guildCode,
          use_stored_key: true
        })
      })

      const data = await response.json()

      if (response.status === 429) {
        toast.warning(
          'Sync Cooldown',
          extractErrorMessage(data, 'Please wait before syncing again')
        )
        setSyncCooldown(true)
        setTimeout(() => setSyncCooldown(false), (data.retryAfter || 30) * 1000)
      } else if (data.success && response.ok) {
        const battlesCount = data.battles_synced || 0
        toast.success(
          'Sync Complete!',
          battlesCount > 0
            ? `Successfully synced ${battlesCount} battles`
            : 'No new battles to sync'
        )
        // Records that OUR run succeeded, not that the feed is fresh; the next
        // freshness poll decides that.
        setStatus((prev) => ({
          ...prev,
          lastAttempt: { ok: true, at: new Date() }
        }))

        setSyncCooldown(true)
        setTimeout(() => setSyncCooldown(false), 30000)
      } else {
        if (data.requiresNewKey) {
          toast.error(
            'API Key Issue',
            'Your API key could not be decrypted. Please re-enter it in settings.'
          )
        } else if (data.requiresOnboarding) {
          toast.error(
            'Setup Required',
            'Guild configuration is missing. Please complete the onboarding process.'
          )
        } else if (data.rateLimited) {
          toast.error(
            'Rate Limited',
            `Please wait ${data.retryAfter} seconds before syncing again`
          )
        } else {
          toast.error(
            'Sync Failed',
            extractErrorMessage(data, 'Unable to sync guild data')
          )
        }
        setStatus((prev) => ({
          ...prev,
          lastAttempt: { ok: false, at: new Date() }
        }))
      }
    } catch (error) {
      logger.error({ err: error }, 'Manual sync error:')
      toast.error('Sync Error', 'Connection failed. Please try again.')
      setStatus((prev) => ({
        ...prev,
        lastAttempt: { ok: false, at: new Date() }
      }))
    } finally {
      setManualSyncing(false)
      setStatus((prev) => ({ ...prev, syncing: false }))
    }
  }

  if (!mounted) {
    return null
  }

  // Grid children shared by the floating panel and the embedded dock mode.
  const syncGrid = (
    <>
      {/* Connection */}
      <div className="flex items-center gap-1">
        {status.online ? (
          <Wifi className="w-3 h-3 text-(--success)" aria-hidden="true" />
        ) : (
          <WifiOff className="w-3 h-3 text-(--danger)" aria-hidden="true" />
        )}
        <span className="text-secondary-wh40k">
          {status.online ? 'Online' : 'Offline'}
        </span>
      </div>

      {/* Ingest state: whether the server sees raid data arriving. */}
      <div className="flex items-center gap-1">
        {!feedLoaded ? (
          <Loader2
            className="w-3 h-3 animate-spin text-secondary-wh40k"
            aria-hidden="true"
          />
        ) : feedAlarm === 'current' ? (
          <CheckCircle
            className="w-3 h-3 text-(--success)"
            aria-hidden="true"
          />
        ) : feedAlarm === 'late' ? (
          <AlertTriangle
            className="w-3 h-3 text-(--warning)"
            aria-hidden="true"
          />
        ) : (
          <AlertTriangle
            className="w-3 h-3 text-(--danger)"
            aria-hidden="true"
          />
        )}
        <span className="text-secondary-wh40k">
          {!feedLoaded
            ? 'Checking feeds'
            : feedAlarm === 'current'
              ? 'Feeds current'
              : feedAlarm === 'late'
                ? 'Feeds delayed'
                : feedAlarm === 'never'
                  ? 'No feed data'
                  : 'Feeds stopped'}
        </span>
      </div>

      {/* Manual sync: availability means we CAN sync; pressing it does not make data fresh. */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          if (!manualSyncing && !syncCooldown && guildCode) {
            handleManualSync()
          }
        }}
        disabled={manualSyncing || syncCooldown || !guildCode}
        className={`
          col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 py-2 text-sm font-semibold
          focus:outline-hidden focus:ring-2 focus:ring-(--accent)
          ${
            manualSyncing
              ? 'bg-(--card-bg) text-secondary-wh40k cursor-wait'
              : justSyncedOk
                ? 'bg-(--card-bg) text-primary-wh40k cursor-default'
                : syncCooldown
                  ? 'bg-(--card-bg) text-secondary-wh40k cursor-not-allowed'
                  : !guildCode
                    ? 'bg-(--card-bg) text-secondary-wh40k cursor-not-allowed'
                    : 'bg-(--accent) text-(--on-accent) hover:bg-(--accent-fill-hover) cursor-pointer'
          }
        `}
        title={
          !guildCode
            ? 'No guild detected'
            : manualSyncing
              ? 'Syncing in progress...'
              : justSyncedOk
                ? 'Last manual sync completed'
                : syncCooldown
                  ? 'Please wait before syncing again'
                  : 'Click to sync guild data'
        }
      >
        {manualSyncing ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Syncing…
          </>
        ) : justSyncedOk ? (
          <>
            <CheckCircle className="size-4" aria-hidden="true" />
            Sync completed
          </>
        ) : !guildCode ? (
          'Select a guild to sync'
        ) : syncCooldown ? (
          'Please wait before syncing'
        ) : (
          <>
            <RefreshCw className="size-4" aria-hidden="true" />
            Sync guild data
          </>
        )}
      </button>
    </>
  )

  const statusBody = (
    <>
      <div
        role="status"
        className="flex items-center gap-2 text-sm font-semibold text-primary-wh40k"
      >
        <span className={getStatusColor()}>{getMainIcon()}</span>
        {getStatusMessage()}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        {syncGrid}
        {feedFreshnessBlock}
      </div>
    </>
  )

  if (embedded) {
    return <div className="space-y-2">{statusBody}</div>
  }

  // While a Tech Priest dock owns the corner, yield the floating chip.
  if (dockActive) {
    return null
  }

  return (
    <div className={CORNER_STACK_SYNC_SLOT_CLASS}>
      {!isExpanded ? (
        <button
          type="button"
          ref={panelToggle}
          className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-xs font-semibold text-primary-wh40k shadow-md hover:border-(--accent)"
          onClick={togglePanel}
          aria-expanded={false}
          aria-label={`Open sync status panel: ${getStatusMessage()}`}
        >
          <span className={getStatusColor()}>{getMainIcon()}</span>
          Sync
        </button>
      ) : (
        <section
          className="max-h-[calc(100dvh_-_var(--mobile-navigation-offset)_-_2rem)] w-[min(19rem,calc(100vw_-_2rem))] space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-3 pt-1.5 shadow-xl"
          aria-label="Sync status panel"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return
            event.preventDefault()
            event.stopPropagation()
            togglePanel()
          }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-(--card-border)">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary-wh40k">
              Guild sync
            </span>
            <button
              ref={panelToggle}
              type="button"
              className="-mr-1.5 grid size-11 place-items-center rounded-lg text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k"
              onClick={togglePanel}
              aria-expanded={true}
              aria-label="Collapse sync status panel"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          {statusBody}
        </section>
      )}
    </div>
  )
}
