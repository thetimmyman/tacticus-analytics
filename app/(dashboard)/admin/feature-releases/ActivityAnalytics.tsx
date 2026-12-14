'use client'

import { useRef, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import {
  type ActivityFilters,
  type ProfileActivity,
  countFormat,
  stampFormat,
  activityShare,
  titleCase,
  parseActivity
} from '@/app/lib/analytics/profile-activity'
import { useAdminRead } from './useAdminRead'
import { ActivityDays } from './ActivityDays'
import { ActivityBreakdown } from './ActivityBreakdown'
import { PlatformSummaryChart } from './PlatformSummaryChart'

const initial = { guild: '', cluster: '', role: '', days: '30' }
type Scope = typeof initial
function activityUrl({ guild, cluster, role, days }: Scope) {
  const params = new URLSearchParams({ days_back: days })
  if (guild) params.set('guild_code', guild)
  if (cluster) params.set('cluster_code', cluster)
  if (role) params.set('role', role)
  return '/api/admin/activity-analytics?' + params
}

const control =
  'min-w-0 h-11 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:text-sm'
function scopeName(name: string | undefined, fallback: string) {
  return name && !isGuildUuid(name) ? name : fallback
}

function Selections({
  scope,
  options,
  update,
  refresh
}: {
  scope: Scope
  options: ActivityFilters | null
  update: (next: Scope) => void
  refresh: () => void
}) {
  const windowRef = useRef<HTMLSelectElement>(null)
  const { guild, cluster, role, days } = scope
  const active = [guild, cluster, role].filter(Boolean).length
  const guilds = (options?.guilds ?? []).filter(
    (g) => !cluster || g.cluster_code === cluster
  )
  const current = guilds.find((g) => g.guild_code === guild)
  const clusters = options?.clusters ?? []
  const roles = options?.roles ?? []
  const clusterLabel = (code: string) =>
    scopeName(options?.clusterNames[code], scopeName(code, 'Cluster'))
  const scopeLabel = [
    cluster &&
      (clusters.includes(cluster)
        ? clusterLabel(cluster)
        : 'Unavailable cluster'),
    guild && (current ? formatGuildDisplayLabel(current) : 'Unavailable guild'),
    role && titleCase(role)
  ]
    .filter(Boolean)
    .join(' · ')
  function select(
    name: 'guild' | 'cluster' | 'role',
    value: string,
    available: boolean,
    choices: ReactNode
  ) {
    return (
      <select
        className={
          control + ' w-full flex-auto sm:w-auto sm:flex-1 sm:basis-32'
        }
        aria-label={titleCase(name)}
        disabled={!options}
        value={value}
        onChange={(event) => {
          const selection = event.target.value
          const next = { ...scope, [name]: selection }
          if (
            name === 'cluster' &&
            selection &&
            current?.cluster_code !== selection
          )
            next.guild = ''
          update(next)
        }}
      >
        <option value="">All {name}s</option>
        {value && !available && (
          <option value={value} disabled>
            Unavailable {name}
          </option>
        )}
        {choices}
      </select>
    )
  }
  return (
    <FilterBar
      primaryFilters={
        <select
          aria-label="Window"
          ref={windowRef}
          className={control + ' w-auto flex-1 basis-32 sm:flex-initial'}
          value={days}
          onChange={(e) => update({ ...scope, days: e.target.value })}
        >
          {[7, 14, 30, 60, 90].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
      }
      secondaryFilters={
        <>
          {select(
            'cluster',
            cluster,
            clusters.includes(cluster),
            clusters.map((code) => (
              <option value={code} key={code}>
                {clusterLabel(code)}
              </option>
            ))
          )}
          {select(
            'guild',
            guild,
            !!current,
            guilds.map((g) => (
              <option value={g.guild_code} key={g.guild_code}>
                {formatGuildDisplayLabel(g)}
              </option>
            ))
          )}
          {select(
            'role',
            role,
            roles.includes(role),
            roles.map((r) => (
              <option value={r} key={r}>
                {titleCase(r)}
              </option>
            ))
          )}
        </>
      }
      secondaryInlineOnWide
      secondaryLabel="Filters"
      activeSecondaryCount={active}
      activeCount={active + Number(days !== initial.days)}
      onReset={() => {
        update(initial)
        windowRef.current?.focus()
      }}
      actions={
        <Button
          variant="outline"
          aria-label="Refresh activity"
          title="Refresh activity"
          className="size-11 min-h-11 px-0!"
          onClick={refresh}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
        </Button>
      }
    >
      {scopeLabel && (
        <p className="text-sm font-medium wrap-anywhere sm:hidden [div:has(>div>button[aria-expanded=true])>&]:hidden">
          {scopeLabel}
        </p>
      )}
    </FilterBar>
  )
}

function Totals({ summary }: { summary: ProfileActivity['summary'] }) {
  const {
    activeCount,
    totalClaimedUsers,
    unrecordedCount,
    inactiveCount,
    daysBack
  } = summary
  const active = activityShare(activeCount, totalClaimedUsers)
  const values = [
    { label: 'Active', count: activeCount, color: 'bg-(--accent)' },
    {
      label: 'Older visit',
      count: inactiveCount - unrecordedCount,
      color: 'bg-(--text-secondary)'
    },
    { label: 'No record', count: unrecordedCount, color: 'bg-(--card-border)' }
  ]
  return (
    <div className="flex min-w-0 flex-col justify-center gap-2 md:gap-4 md:pr-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-3xl font-bold tracking-tight tabular-nums md:text-4xl xl:text-5xl">
          {active}
        </span>
        <div className="text-sm leading-snug">
          <strong className="block">Active in {daysBack} days</strong>
          <span className="text-secondary-wh40k">
            {countFormat.format(totalClaimedUsers)} claimed{' '}
            {totalClaimedUsers === 1 ? 'profile' : 'profiles'}
          </span>
        </div>
      </div>
      <div
        className="flex h-2 gap-px overflow-hidden rounded-sm md:h-3"
        aria-hidden="true"
      >
        {values
          .filter((v) => v.count > 0)
          .map(({ label, color, count }) => (
            <span key={label} className={color} style={{ flex: count }} />
          ))}
      </div>
      <dl className="grid grid-cols-3 gap-x-1 gap-y-2 md:grid-cols-1">
        {values.map(({ label, count, color }) => (
          <div
            key={label}
            className="flex flex-col gap-x-2 md:flex-row md:items-center md:justify-between"
          >
            <dt className="flex items-center gap-1 text-xs text-secondary-wh40k md:gap-2 md:text-sm">
              <span
                aria-hidden="true"
                className={'size-2 shrink-0 rounded-sm ' + color}
              />
              {label}
            </dt>
            <dd className="text-base font-semibold tabular-nums">
              {countFormat.format(count)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function ActivityAnalytics() {
  const [scope, setScope] = useState(initial)
  const [previous, setPrevious] = useState<ActivityFilters | null>(null)
  const path = activityUrl(scope)
  const { data, failed, refresh } = useAdminRead(path, parseActivity)
  const remember = () => {
    if (data) setPrevious(data.filters)
  }
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <Panel>
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-lg font-semibold">Last recorded activity</h2>
            {data && (
              <time
                className="text-xs text-secondary-wh40k"
                dateTime={data.summary.asOf}
              >
                As of {stampFormat.format(Date.parse(data.summary.asOf))}
              </time>
            )}
          </div>
          <Selections
            scope={scope}
            options={data?.filters ?? previous}
            update={(next) => {
              remember()
              setScope(next)
            }}
            refresh={() => {
              remember()
              refresh()
            }}
          />
          {failed ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>Couldn’t load activity for this selection.</span>
              <Button
                className="min-h-11 text-sm"
                variant="outline"
                onClick={refresh}
              >
                Retry activity
              </Button>
            </div>
          ) : !data ? (
            <p role="status" className="text-sm text-secondary-wh40k">
              Loading activity…
            </p>
          ) : !data.summary.totalClaimedUsers ? (
            <p role="status" className="text-sm">
              No claimed profiles match this selection.
            </p>
          ) : (
            <div className="grid min-w-0 gap-3 border-t border-(--card-border) pt-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,2.25fr)]">
              <Totals summary={data.summary} />
              <ActivityDays intervals={data.dailyActivity} />
            </div>
          )}
        </div>
      </Panel>
      {data && data.summary.totalClaimedUsers > 0 && (
        <ActivityBreakdown data={data} />
      )}
      <PlatformSummaryChart />
    </div>
  )
}
