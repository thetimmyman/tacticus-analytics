'use client'
import { useId, useMemo, useState } from 'react'
import { ChevronRight, Users } from 'lucide-react'
import {
  Button,
  Chip,
  DataTable,
  EmptyState,
  Panel,
  SegmentedToggle,
  Stat,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { LineupPortrait } from '../wars/_components/LineupPortrait'
import { formatCount } from '@/app/lib/war/meta-insights/meta-insights'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type { HeroUsage } from './types'
import { buildUsageRows, visibleUsage, type UsageRow } from './usage-rows'

export { buildUsageRows }

const control =
  'min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm'
const toggle =
  'w-full sm:w-auto [&_button]:min-h-11 [&_button]:px-2 sm:[&_button]:px-3 sm:[&_button]:text-sm'
type Type = 'all' | 'heroes' | 'machines'

function UnitLabel({ row }: { row: UsageRow }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="w-9 shrink-0">
        <LineupPortrait
          unit={{
            id: row.unitId,
            name: row.name,
            portraitUrl: row.portraitUrl
          }}
        />
      </span>
      <span className="min-w-0 text-sm font-semibold text-primary-wh40k wrap-anywhere">
        {row.name}
      </span>
      {row.isMow && (
        <Chip tone="neutral" icon={null}>
          MoW
        </Chip>
      )}
    </span>
  )
}

function PlayerBreakdown({
  row,
  onClose
}: {
  row: UsageRow
  onClose: () => void
}) {
  const title = useId()
  const [query, setQuery] = useState('')
  const players = row.players.filter((p) =>
    (p.name || 'Unnamed member')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  )
  return (
    <ModalShell
      contentClassName="bg-(--dropdown-bg-solid)!"
      size="md"
      onClose={onClose}
      titleId={title}
    >
      <div>
        <h3 id={title} className="mb-2 text-base font-semibold">
          Who fielded <span className="wrap-anywhere">{row.name}</span>?
        </h3>
        <p className="text-sm text-secondary-wh40k">
          {formatCount(row.timesFielded)}{' '}
          {row.timesFielded === 1 ? 'fielding' : 'fieldings'} · {row.usedBy}{' '}
          {row.usedBy === 1 ? 'player' : 'players'} · active war
        </p>
      </div>
      {row.usedBy > 5 && (
        <input
          aria-label="Search players"
          placeholder="Search players"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={control + ' w-full'}
        />
      )}
      <ul className="divide-y divide-(--card-border)" aria-label="Players">
        {players.map((player) => (
          <li
            key={player.key}
            className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2"
          >
            <span className="min-w-0 flex-1 basis-32 text-sm font-semibold wrap-anywhere">
              {player.name || 'Unnamed member'}
            </span>
            <span className="flex gap-3">
              <Stat
                size="sm"
                align="end"
                label="Fielded"
                value={formatCount(player.fielded)}
              />
              <Stat
                size="sm"
                align="end"
                label="Losses"
                value={formatCount(player.losses)}
              />
            </span>
          </li>
        ))}
      </ul>
      {!players.length && (
        <p role="status" className="text-sm">
          No matching players.
        </p>
      )}
      <p className="text-xs text-secondary-wh40k">
        Members with the same name appear separately. Battle records can have
        incomplete HP data.
      </p>
    </ModalShell>
  )
}

export default function WarRoomAnalytics({
  usage,
  myUsage,
  catalog
}: {
  usage: HeroUsage[]
  myUsage?: HeroUsage[]
  catalog: HeroCatalog | undefined
}) {
  const [scope, setScope] = useState<'guild' | 'mine'>('guild')
  const [type, choose] = useState<Type>('all')
  const [text, search] = useState('')
  const [open, inspect] = useState<string>()
  const rows = useMemo(
    () => buildUsageRows(scope === 'mine' ? (myUsage ?? []) : usage, catalog),
    [scope, myUsage, usage, catalog]
  )
  const shown = visibleUsage(rows, type, text)
  const selected = rows.find((r) => r.unitId === open)
  const maximum = rows[0]?.timesFielded || 1
  const total = shown.reduce((n, r) => n + r.timesFielded, 0)
  const losses = shown.reduce((n, r) => n + r.timesDied, 0)
  const filtered = type !== 'all' || !!text
  const players = (row: UsageRow) =>
    row.usedBy ? (
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold tabular-nums text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-(--primary)"
        aria-label={
          row.usedBy +
          ' ' +
          (row.usedBy === 1 ? 'player' : 'players') +
          ' who fielded ' +
          row.name
        }
        aria-haspopup="dialog"
        onClick={() => inspect(row.unitId)}
      >
        <Users className="size-4" aria-hidden />
        <span>{row.usedBy}</span>
        <ChevronRight className="size-4" aria-hidden />
      </button>
    ) : (
      <span aria-label="Player count unavailable">—</span>
    )
  const meter = (row: UsageRow) => (
    <BarMeter
      value={(100 * row.timesFielded) / maximum}
      size="xs"
      ariaLabel={row.name + ' compared with the most fielded unit'}
      animate={false}
    />
  )
  const columns: DataTableColumn<UsageRow>[] = [
    {
      key: 'unit',
      header: 'Unit',
      rowHeader: true,
      sortValue: (r) => r.name,
      headerClassName: 'w-[36%]',
      render: (row) => <UnitLabel row={row} />
    },
    {
      key: 'fielded',
      header: 'Fielded',
      sortValue: (r) => r.timesFielded,
      align: 'right',
      render: (row) => (
        <div className="flex min-w-0 items-center justify-end gap-2">
          <div className="min-w-0 flex-1">{meter(row)}</div>
          <span className="min-w-7 text-sm font-bold tabular-nums">
            {formatCount(row.timesFielded)}
          </span>
        </div>
      )
    },
    ...(scope === 'guild'
      ? [
          {
            key: 'players',
            header: 'Players',
            headerClassName: 'w-32',
            sortValue: (r: UsageRow) => r.usedBy,
            align: 'right' as const,
            render: players
          }
        ]
      : []),
    {
      key: 'losses',
      header: 'Losses',
      align: 'right',
      headerClassName: 'w-28',
      sortValue: (r) => r.timesDied,
      render: (r) => formatCount(r.timesDied)
    }
  ]
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Hero usage this war</h2>
        {myUsage !== undefined && (
          <SegmentedToggle<'guild' | 'mine'>
            label="Usage scope"
            className={toggle}
            value={scope}
            onChange={setScope}
            options={[
              { value: 'guild', label: 'Guild' },
              { value: 'mine', label: 'My usage' }
            ]}
          />
        )}
      </div>
      {rows.length === 0 ? (
        <Panel>
          <EmptyState
            title={
              scope === 'guild'
                ? 'No hero usage recorded this war yet.'
                : 'No usage found for you this war.'
            }
            size="sm"
          >
            {scope === 'guild'
              ? 'Usage appears when an active war has recorded attacks.'
              : 'Switch to Guild to see the whole team.'}
          </EmptyState>
        </Panel>
      ) : (
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <input
              aria-label="Search units"
              type="search"
              value={text}
              onChange={(e) => search(e.target.value)}
              className={control + ' w-32 flex-1 basis-32'}
              placeholder="Find a unit"
            />
            <select
              className={control + ' w-32 sm:w-36'}
              aria-label="Unit type"
              value={type}
              onChange={(e) => choose(e.target.value as Type)}
            >
              <option value="all">All units</option>
              <option value="heroes">Heroes</option>
              <option value="machines">Machines</option>
            </select>
            {filtered && (
              <Button
                type="button"
                className="min-h-11 px-2 text-sm"
                variant="outline"
                onClick={() => {
                  search('')
                  choose('all')
                }}
              >
                Reset
              </Button>
            )}
          </div>
          <div
            role="status"
            className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm tabular-nums"
          >
            <span>
              <strong>
                {filtered ? shown.length + ' of ' : ''}
                {rows.length}
              </strong>{' '}
              {rows.length === 1 ? 'unit' : 'units'} · {formatCount(total)}{' '}
              {total === 1 ? 'fielding' : 'fieldings'} · {formatCount(losses)}{' '}
              {losses === 1 ? 'loss' : 'losses'}
            </span>
            {scope === 'guild' && (
              <span className="text-xs text-secondary-wh40k">
                Select a player count to see who used the unit.
              </span>
            )}
          </div>
          <DataTable
            aria-label="Unit usage"
            key={scope}
            rows={shown}
            columns={columns}
            rowKey={(r) => r.unitId}
            density="compact"
            defaultSort={{ key: 'fielded', direction: 'desc' }}
            className="lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)"
            tableClassName="table-fixed [&_th]:whitespace-normal! [&_th[scope=row]]:py-2! [&_td]:py-2!"
            mobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                  <div className="flex-1 basis-32">
                    <UnitLabel row={row} />
                  </div>
                  {scope === 'guild' && players(row)}
                </div>
                <div className="flex justify-between text-xs tabular-nums">
                  <span>
                    Fielded <strong>{formatCount(row.timesFielded)}</strong>
                  </span>
                  <span>
                    Losses <strong>{formatCount(row.timesDied)}</strong>
                  </span>
                </div>
                {meter(row)}
              </div>
            )}
            empty={
              <p className="py-8 text-center text-sm" role="status">
                No matching units. Try another search or reset the filters.
              </p>
            }
          />
          <p className="text-xs text-secondary-wh40k">
            Bars compare fieldings with the most used unit in this view. Losses
            count recorded defeats. After-battle HP can be incomplete.
          </p>
        </>
      )}
      {selected && (
        <PlayerBreakdown row={selected} onClose={() => inspect(undefined)} />
      )}
    </div>
  )
}
