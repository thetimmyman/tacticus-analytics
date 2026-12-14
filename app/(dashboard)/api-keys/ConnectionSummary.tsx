import type { ReactNode } from 'react'
import { CheckCircle2, CircleHelp, ShieldOff, Unplug } from 'lucide-react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { formatRelativeTime } from '@/app/lib/utils/date-format'
import { Panel } from '@tacticus/ui-kit'
import { validDate, type GuildConfig } from './connection'

function keyState(config: GuildConfig) {
  if (config.has_api_key === false)
    return {
      title: 'No key saved',
      Icon: Unplug,
      style: 'text-secondary-wh40k',
      caption: 'Add a guild key to connect roster and raid updates.'
    }
  if (config.api_key_is_valid === true)
    return {
      title: 'Verified',
      Icon: CheckCircle2,
      style: 'text-(--success)',
      caption: 'The key passed its last check.'
    }
  if (config.api_key_is_valid === false)
    return {
      title: 'Check failed',
      Icon: ShieldOff,
      style: 'text-(--danger)',
      caption: 'Use a valid key for this guild to restore updates.'
    }
  return {
    title: 'No check recorded',
    Icon: CircleHelp,
    style: 'text-secondary-wh40k',
    caption: config.has_api_key
      ? 'A key is saved. Its last check is unavailable.'
      : 'The guild connection could not be confirmed.'
  }
}

function localDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(value))
}

export function ConnectionSummary({
  config,
  actions
}: {
  config: GuildConfig
  actions?: ReactNode
}) {
  const mounted = useHasMounted()
  const { Icon, style, title, caption } = keyState(config)
  const verified = validDate(config.api_key_last_validated)
  const synced = validDate(config.last_successful_sync)
  const autoSync = config.auto_sync_enabled
  const syncCaption = synced
    ? mounted
      ? localDate(synced)
      : '—'
    : config.last_successful_sync === null
      ? 'None recorded'
      : 'Unknown'
  const dateText = verified
    ? mounted
      ? (config.api_key_is_valid ? 'Last verified ' : 'Last checked ') +
        formatRelativeTime(verified, Date.now())
      : '—'
    : config.api_key_last_validated || config.has_api_key === null
      ? 'Unknown'
      : 'Never'
  return (
    <Panel
      flush
      aria-label="Guild connection"
      className="bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_7%,transparent)] to-transparent"
    >
      <div className="grid gap-3 p-(--kit-pad) md:grid-cols-[1fr_1.1fr] md:items-center md:gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full border border-(--card-border) bg-(--bg-secondary)">
            <Icon className={'size-6 ' + style} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-primary-wh40k">{title}</h2>
            <p className="text-sm text-secondary-wh40k">{caption}</p>
          </div>
          {actions}
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-(--card-border) pt-3 text-sm md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <div>
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              Recorded check
            </dt>
            <dd className="mt-1 font-semibold text-primary-wh40k">
              <time
                dateTime={verified ?? undefined}
                data-testid="last-verified-display"
              >
                {dateText}
              </time>
              {verified && mounted && (
                <span className="mt-0.5 block text-xs font-normal text-secondary-wh40k">
                  {localDate(verified)}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              Automatic sync
            </dt>
            <dd className="mt-1 font-semibold text-primary-wh40k">
              {autoSync == null ? 'Unknown' : autoSync ? 'On' : 'Off'}
            </dd>
            <dt className="mt-0.5 text-xs text-secondary-wh40k">
              Last successful sync
            </dt>
            <dd className="text-xs text-secondary-wh40k">
              <time
                data-testid="last-sync-display"
                dateTime={synced ?? undefined}
              >
                {syncCaption}
              </time>
            </dd>
          </div>
        </dl>
      </div>
    </Panel>
  )
}
