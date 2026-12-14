'use client'

import { useState, useEffect } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle,
  Loader2,
  RefreshCw,
  Wifi,
  WifiOff,
  CircleHelp,
  Clock3
} from 'lucide-react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { useGuildCode } from '@/app/hooks/useClusterContext'
import { useCornerDock } from '@/app/providers/CornerDockContext'
import {
  useSyncFeedFreshness,
  worstStatus
} from '@/app/lib/hooks/useSyncFeedFreshness'
import { useOperationalStatus } from '@/app/(dashboard)/_components/useOperationalStatus'
import { SyncStatusDialog } from './SyncStatusDialog'
import { useGuildSyncRequest } from './useGuildSyncRequest'

interface SyncStatusPanelProps {
  /** Show the same information inside an existing dock. */
  embedded?: boolean
}

export function SyncStatusPanel({
  embedded = false
}: SyncStatusPanelProps = {}) {
  const guildCode = useGuildCode() || null
  const { dockActive, systemStatus } = useCornerDock()
  const service = useOperationalStatus(
    systemStatus && (!dockActive || embedded)
  )
  if (dockActive && !embedded) return null
  return (
    <GuildStatus
      service={service}
      key={guildCode}
      guildCode={guildCode}
      embedded={embedded}
    />
  )
}

const services = {
  green: { label: 'Operational', icon: CheckCircle, color: 'text-(--success)' },
  yellow: { label: 'Degraded', icon: AlertTriangle, color: 'text-(--warning)' },
  red: { label: 'Down', icon: AlertTriangle, color: 'text-(--danger)' }
}
const feedLabels = {
  current: 'Feeds current',
  late: 'Feeds delayed',
  overdue: 'Feeds stopped',
  never: 'No feed data'
}

function GuildStatus({
  service,
  guildCode,
  embedded
}: {
  service: ReturnType<typeof useOperationalStatus>
  guildCode: string | null
  embedded: boolean
}) {
  const mounted = useHasMounted()
  const { systemStatus } = useCornerDock()
  const [online, setOnline] = useState(true)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  const feed = useSyncFeedFreshness(mounted && !!guildCode, guildCode ?? '')
  const request = useGuildSyncRequest(guildCode, feed.refresh)
  if (!mounted) return null

  const report = service.unavailable ? null : service.value
  const platform = report ? services[report.state] : null
  const reading = worstStatus(feed.readings)
  const stopped = reading === 'never' || reading === 'overdue'
  const failed = request.result?.kind === 'error'
  const checking = feed.checking || service.checking
  const checkingUnknown =
    feed.unavailable || (systemStatus && service.unavailable)
  const statusMessage = !online
    ? 'Disconnected'
    : request.pending
      ? 'Syncing'
      : !guildCode
        ? 'No guild selected'
        : feed.unavailable
          ? 'Update time unavailable'
          : reading === 'never'
            ? 'No data yet'
            : reading === 'overdue'
              ? 'Updates stopped'
              : failed
                ? 'Sync failed'
                : reading === 'late'
                  ? 'Updates delayed'
                  : reading === 'current'
                    ? 'Up to date'
                    : 'Checking for updates'
  const hasIncident = report && report.state !== 'green'
  const warning = failed || reading === 'late' || hasIncident
  const Icon = !online
    ? WifiOff
    : request.pending
      ? RefreshCw
      : stopped || warning
        ? AlertTriangle
        : checkingUnknown
          ? CircleHelp
          : Activity
  const tone =
    !online || stopped || report?.state === 'red'
      ? 'text-(--danger)'
      : warning
        ? 'text-(--warning)'
        : checkingUnknown
          ? 'text-secondary-wh40k'
          : reading === 'current'
            ? 'text-(--success)'
            : 'text-primary-wh40k'

  const syncDisabled =
    request.pending || request.cooldown || !guildCode || !online
  const statusBody = (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p
          role="status"
          className="flex items-center gap-2 text-base font-semibold text-primary-wh40k"
        >
          <Icon
            className={
              tone + (request.pending ? ' motion-safe:animate-spin' : '')
            }
            size={19}
            aria-hidden
          />
          <span>{statusMessage}</span>
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary-wh40k">
          {online ? (
            <Wifi size={15} aria-hidden />
          ) : (
            <WifiOff size={15} aria-hidden />
          )}
          <span>{online ? 'Online' : 'Offline'}</span>
        </span>
      </div>
      {feed.loaded && (
        <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-secondary-wh40k">
            <span>
              {feed.unavailable || !online
                ? 'Last known update'
                : 'Last guild update'}
            </span>
            {reading && !feed.unavailable && online && (
              <span className="font-semibold text-primary-wh40k">
                {feedLabels[reading]}
              </span>
            )}
          </div>
          {feed.readings.map((item) => (
            <div
              key={item.key}
              className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1"
            >
              <strong className="text-xl font-bold tracking-tight text-primary-wh40k tabular-nums">
                {item.ageSeconds == null ? 'No update recorded' : item.ageLabel}
              </strong>
              <span className="inline-flex items-center gap-1.5 text-xs text-secondary-wh40k">
                <Clock3 size={14} aria-hidden />
                {item.label + ' ' + item.cadenceLabel}
              </span>
            </div>
          ))}
        </div>
      )}
      {systemStatus && (
        <section
          aria-label="System status"
          className="space-y-1 border-y border-(--card-border) py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="font-semibold text-primary-wh40k">
              Platform status
            </h3>
            {platform && online && (
              <span className="inline-flex items-center gap-1.5 font-medium text-primary-wh40k">
                <platform.icon
                  size={16}
                  aria-hidden
                  className={platform.color}
                />
                {platform.label}
              </span>
            )}
          </div>
          <p className="wrap-anywhere text-secondary-wh40k">
            {!online || service.unavailable
              ? 'Service status unavailable'
              : (report?.summary ?? 'Checking the service…')}
          </p>
        </section>
      )}
      {(guildCode || systemStatus) && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 font-medium text-primary-wh40k hover:bg-(--hover-bg) disabled:cursor-default"
            disabled={checking || !online}
            onClick={() => {
              feed.refresh()
              service.refresh()
            }}
          >
            <RefreshCw
              size={15}
              aria-hidden
              className={checking ? 'motion-safe:animate-spin' : ''}
            />
            <span>{checking ? 'Checking…' : 'Check again'}</span>
          </button>
          {systemStatus && (
            <Link
              href="/status"
              className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary-wh40k hover:underline"
            >
              Service report <ArrowUpRight size={15} aria-hidden />
            </Link>
          )}
        </div>
      )}
      <div className="space-y-2">
        <p className="text-sm text-secondary-wh40k">
          {guildCode
            ? 'Request a raid update for your guild using its saved key.'
            : 'Join a guild to request a raid update.'}
        </p>
        <button
          type="button"
          className={
            'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 py-2 font-semibold ' +
            (syncDisabled
              ? 'cursor-default border border-(--card-border) bg-(--card-bg) text-secondary-wh40k'
              : 'bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-on-cta-wh40k hover:filter-none')
          }
          onClick={() => void request.sync()}
          title={guildCode ? 'Click to sync guild data' : 'No guild detected'}
          disabled={syncDisabled}
        >
          {request.pending ? (
            <Loader2
              size={17}
              aria-hidden
              className="motion-safe:animate-spin"
            />
          ) : request.result?.kind === 'success' ? (
            <CheckCircle size={17} aria-hidden />
          ) : (
            <RefreshCw size={17} aria-hidden />
          )}
          <span>
            {request.pending
              ? 'Syncing…'
              : request.result?.kind === 'success'
                ? 'Sync completed'
                : request.cooldown
                  ? 'Please wait before syncing'
                  : 'Sync guild data'}
          </span>
        </button>
        <div aria-live="polite" aria-atomic="true" className="empty:hidden">
          {request.result && (
            <p className="text-sm text-primary-wh40k">
              {request.result.message}
            </p>
          )}
        </div>
      </div>
    </div>
  )

  return embedded ? (
    statusBody
  ) : (
    <SyncStatusDialog
      description={
        statusMessage +
        (systemStatus && online
          ? ' · ' +
            (platform?.label ??
              (service.unavailable
                ? 'Service status unavailable'
                : 'Checking the service'))
          : '')
      }
      icon={
        <Icon
          size={19}
          aria-hidden
          className={request.pending ? 'motion-safe:animate-spin' : undefined}
        />
      }
    >
      {statusBody}
    </SyncStatusDialog>
  )
}
