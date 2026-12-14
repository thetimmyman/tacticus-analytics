'use client'

import { useState } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import {
  ClientDate,
  DataTable,
  Panel,
  SegmentedToggle,
  Stat,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import type { ClusterReport } from './cluster-report-data'
import type { GuildMetrics as Guild } from './leader-analytics-model'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
type Props = {
  result: ClusterReport
  activity: (guild: string) => void
  retry: () => void
  refreshing: boolean
}
type Mode = 'damage' | 'roster'
const absent = (
  <span>
    <span aria-hidden>—</span>
    <span className="sr-only">Unavailable</span>
  </span>
)

export function GuildStandings({ result, activity, retry, refreshing }: Props) {
  const [mode, setMode] = useState<Mode>('damage')
  const { metrics, missing, guildLabels } = result
  const total = metrics.reduce((sum, row) => sum + row.totalDamage, 0)
  const tokens = metrics.reduce((sum, row) => sum + row.totalBattles, 0)
  const bombs = metrics.reduce((sum, row) => sum + row.bombCount, 0)
  const name = (row: Guild) => guildLabels[row.guild] ?? 'Guild'
  const open = (row: Guild) => (
    <button
      type="button"
      onClick={() => activity(row.guild)}
      aria-label={'Activity for ' + name(row)}
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) hover:underline"
    >
      Activity
      <ArrowUpRight aria-hidden className="size-3.5" />
    </button>
  )
  const identity: DataTableColumn<Guild> = {
    key: 'guild',
    header: 'Guild',
    sortValue: name,
    rowHeader: true,
    render: (row) => (
      <span className="block min-w-24 text-sm font-semibold wrap-anywhere text-primary-wh40k">
        {name(row)}
      </span>
    )
  }
  const action: DataTableColumn<Guild> = {
    key: 'activity',
    header: <span className="sr-only">Activity</span>,
    headerTitle: 'View guild activity',
    sortable: false,
    align: 'right',
    render: open
  }
  const meter = (row: Guild) => (
    <BarMeter
      ariaLabel={name(row) + ' share of total damage'}
      value={total > 0 ? (row.totalDamage / total) * 100 : 0}
      animate={false}
      size="xs"
    />
  )
  const damage: DataTableColumn<Guild>[] = [
    identity,
    {
      key: 'damage',
      header: 'Total damage',
      align: 'right',
      sortValue: (row) => row.totalDamage,
      render: (row) => (
        <div className="min-w-32 space-y-1">
          <b>{number.format(row.totalDamage)}</b>
          {meter(row)}
        </div>
      )
    },
    {
      key: 'perPlayer',
      header: 'Per player',
      align: 'right',
      sortValue: (row) => row.avgDamagePerPlayer,
      render: (row) => number.format(row.avgDamagePerPlayer)
    },
    {
      key: 'players',
      header: 'Participants',
      align: 'right',
      sortValue: (row) => row.totalPlayers,
      render: (row) => number.format(row.totalPlayers)
    },
    {
      key: 'tokens',
      header: 'Tokens',
      align: 'right',
      sortValue: (row) => row.totalBattles,
      render: (row) => number.format(row.totalBattles)
    },
    {
      key: 'rate',
      header: 'Tokens per attacker',
      align: 'right',
      sortValue: (row) => row.avgTokensPerPlayer,
      render: (row) =>
        row.totalBattles ? decimal.format(row.avgTokensPerPlayer) : absent
    },
    {
      key: 'bombs',
      header: 'Bombs',
      align: 'right',
      sortValue: (row) => row.bombCount,
      render: (row) => number.format(row.bombCount)
    },
    {
      key: 'lap',
      header: 'Last lap',
      align: 'right',
      sortValue: (row) => row.finalLoop ?? -1,
      render: (row) => row.finalLoop ?? absent
    },
    action
  ]
  const roster: DataTableColumn<Guild>[] = [
    identity,
    {
      key: 'active',
      header: 'Active',
      align: 'right',
      sortValue: (row) => (row.guildApiStatus ? row.activePlayers : -1),
      render: (row) => (row.guildApiStatus ? row.activePlayers : absent)
    },
    {
      key: 'roster',
      header: 'Roster',
      align: 'right',
      sortValue: (row) => (row.guildApiStatus ? row.totalRosterPlayers : -1),
      render: (row) => (row.guildApiStatus ? row.totalRosterPlayers : absent)
    },
    {
      key: 'claimed',
      header: 'Claimed profiles',
      align: 'right',
      sortValue: (row) => row.claimedProfiles,
      render: (row) =>
        missing.includes('claimed profiles') ? absent : row.claimedProfiles
    },
    {
      key: 'veterans',
      header: 'Veterans',
      align: 'right',
      sortValue: (row) => row.veteranPlayers,
      render: (row) =>
        missing.includes('veterans') ? absent : row.veteranPlayers
    },
    {
      key: 'connected',
      header: 'Player API keys',
      align: 'right',
      sortValue: (row) => row.playersWithApiKey ?? -1,
      render: (row) =>
        row.playersWithApiKey == null ? (
          absent
        ) : (
          <span>
            {row.playersWithApiKey} of {row.totalRosterPlayers}
          </span>
        )
    },
    {
      key: 'sync',
      header: 'Guild API',
      sortValue: (row) => row.guildApiStatus ?? '',
      render: (row) =>
        !row.guildApiStatus ? (
          absent
        ) : row.guildApiStatus === 'configured' ? (
          <span className="inline-flex items-center gap-1">
            <Check aria-hidden className="size-4 text-(--success)" />
            Configured
          </span>
        ) : (
          'Not configured'
        )
    },
    {
      key: 'latest',
      header: 'Last activity',
      sortValue: (row) =>
        row.lastDataUpdate ? Date.parse(row.lastDataUpdate) : -1,
      render: (row) =>
        row.lastDataUpdate ? (
          <ClientDate date={row.lastDataUpdate} format="full" />
        ) : (
          absent
        )
    },
    action
  ]
  const fields = mode === 'damage' ? damage : roster
  return (
    <div className="space-y-(--kit-gap)">
      <Panel
        as="div"
        className="bg-[radial-gradient(ellipse_16rem_10rem_at_0%_100%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent)]"
      >
        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-(--kit-gap) sm:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <Stat size="lg" label="Total damage" value={number.format(total)} />
          <Stat size="lg" label="Battle tokens" value={number.format(tokens)} />
          <Stat size="lg" label="Bombs" value={number.format(bombs)} />
          <Stat size="lg" label="Guilds" value={metrics.length} />
        </div>
      </Panel>
      <Panel
        flush
        className="max-lg:border-0 max-lg:bg-transparent max-lg:[&>div:first-child]:border-0 max-lg:[&>div:first-child]:px-0"
        headingLevel={2}
        title={mode === 'damage' ? 'Guild performance' : 'Roster & sync'}
        meta={
          mode === 'damage'
            ? 'Damage includes bombs. Token averages count players who spent a token.'
            : 'Current roster and connections. Veterans played in each of the last five seasons.'
        }
        actions={
          <SegmentedToggle<Mode>
            label="Guild metrics"
            value={mode}
            onChange={setMode}
            className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:text-sm"
            options={[
              { value: 'damage', label: 'Damage' },
              { value: 'roster', label: 'Roster & sync' }
            ]}
          />
        }
      >
        {mode === 'roster' && missing.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--card-border) p-(--kit-pad)">
            <p role="status" className="text-sm text-primary-wh40k">
              {missing.length === 1 && missing[0] === 'API coverage'
                ? 'API coverage is unavailable.'
                : 'Unavailable data includes ' + missing.join(', ') + '.'}
            </p>
            <button
              type="button"
              disabled={refreshing}
              onClick={retry}
              className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
            >
              {refreshing ? 'Refreshing…' : 'Retry roster'}
            </button>
          </div>
        )}
        <DataTable<Guild>
          key={mode}
          rows={metrics}
          rowKey={(row) => row.guild}
          columns={fields}
          density="compact"
          stickyHeader
          stickyFirstColumn
          defaultSort={
            mode === 'damage'
              ? { key: 'damage', direction: 'desc' }
              : { key: 'guild', direction: 'asc' }
          }
          aria-label={
            mode === 'damage' ? 'Guild performance' : 'Roster and connections'
          }
          mobileCard={(row) => (
            <div className="min-w-0 space-y-2">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <h3 className="min-w-0 text-sm font-bold wrap-anywhere text-primary-wh40k">
                  {name(row)}
                </h3>
                {open(row)}
              </div>
              {mode === 'damage' && (
                <div className="min-w-0 space-y-1.5">
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 text-xs text-secondary-wh40k">
                    <b className="text-base wrap-anywhere text-primary-wh40k tabular-nums">
                      {number.format(row.totalDamage)}
                    </b>
                    <span>
                      {total > 0
                        ? decimal.format((row.totalDamage / total) * 100) +
                          '% of damage'
                        : 'Total damage'}
                    </span>
                  </div>
                  {meter(row)}
                </div>
              )}
              <dl
                className={
                  'grid min-w-0 gap-2 text-xs text-secondary-wh40k ' +
                  (mode === 'damage'
                    ? 'grid-cols-3'
                    : 'grid-cols-2 sm:grid-cols-3')
                }
              >
                {fields.slice(mode === 'damage' ? 2 : 1, -1).map((col) => (
                  <div className="min-w-0 wrap-anywhere" key={col.key}>
                    <dt>{col.header}</dt>
                    <dd className="mt-0.5 font-semibold text-primary-wh40k tabular-nums">
                      {col.render(row)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        />
      </Panel>
    </div>
  )
}
