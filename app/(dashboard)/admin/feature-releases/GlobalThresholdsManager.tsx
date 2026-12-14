'use client'

import { useState, useRef, useEffect, useId } from 'react'
import Image from 'next/image'
import {
  Button,
  Panel,
  DataTable,
  type DataTableColumn
} from '@tacticus/ui-kit'
import {
  RARITY_HIERARCHY,
  getRarityConfig,
  type Rarity
} from '@tacticus/app-core/rarity-utils'
import { ChevronDown, NotebookPen, RefreshCw } from 'lucide-react'
import { getRankIconUrl } from '@/app/(dashboard)/roster/utils/roster-helpers'
import {
  levels,
  locationKey,
  type Threshold,
  type Level
} from './threshold-editor'
import { useGlobalThresholds } from './useGlobalThresholds'
import { ThresholdEditor } from './ThresholdEditor'

function RarityLabel({ rarity }: { rarity: Rarity }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-primary-wh40k">
      <span
        className="size-2.5 shrink-0 rotate-45 rounded-xs"
        aria-hidden="true"
        style={{ backgroundColor: getRarityConfig(rarity).color }}
      />
      {rarity}
    </span>
  )
}

function Entry({
  row,
  level,
  start,
  phone = false,
  saved
}: {
  row: Threshold | undefined
  level: Level
  start: (item: Threshold) => void
  phone?: boolean
  saved: string
}) {
  const description = useId()
  const title = phone && (
    <span className="block text-xs font-medium text-secondary-wh40k">
      {level}
    </span>
  )
  if (!row)
    return (
      <div className="rounded-md border border-dashed border-(--card-border) p-2 text-center text-sm text-secondary-wh40k">
        {title}Not set
      </div>
    )
  const icon = getRankIconUrl(row.min_rank_index)
  const name = locationKey(row)
  return (
    <button
      type="button"
      data-entry={name}
      aria-describedby={description}
      onClick={() => start(row)}
      className={
        'group relative flex min-h-11 w-full min-w-0 flex-wrap items-center justify-center gap-x-2 rounded-lg border px-1 py-1.5 text-center text-primary-wh40k hover:bg-(--hover-bg) hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) ' +
        (saved === name
          ? 'border-(--accent) bg-(--hover-bg)'
          : 'border-(--card-border) bg-(--bg-secondary)')
      }
    >
      <span className="sr-only">{'Edit ' + (phone ? row.rarity : name)} </span>
      <span hidden id={description}>
        {'Active ' +
          (row.min_ability_active ?? 'no minimum') +
          '. Passive ' +
          (row.min_ability_passive ?? 'no minimum') +
          (row.notes ? '. Has notes.' : '')}
      </span>
      {icon && !phone && (
        <Image
          unoptimized
          src={icon}
          width={30}
          height={30}
          alt=""
          className="size-7 shrink-0 lg:max-xl:hidden"
        />
      )}
      <span className={'min-w-0 text-left ' + (phone ? 'w-full px-1' : '')}>
        {phone && (
          <span className="flex min-h-6 items-center justify-between gap-1">
            {title}
            {icon && (
              <Image
                unoptimized
                width={24}
                height={24}
                src={icon}
                alt=""
                className="size-6 shrink-0"
              />
            )}
          </span>
        )}
        <span className="block text-sm font-semibold wrap-break-word">
          {row.min_rank}
        </span>
        <span className="flex items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-secondary-wh40k">
          <span>A {row.min_ability_active ?? '—'}</span>
          <span>P {row.min_ability_passive ?? '—'}</span>
          {row.notes && <NotebookPen aria-hidden="true" className="size-3.5" />}
        </span>
      </span>
    </button>
  )
}

function Matrix({
  rows,
  rarity,
  start,
  saved
}: {
  rows: Threshold[]
  rarity: string
  start: (item: Threshold) => void
  saved: string
}) {
  const all = RARITY_HIERARCHY.filter((name) => !rarity || name === rarity)
  function entry(name: Rarity, level: Level, phone = false) {
    return (
      <Entry
        key={level}
        level={level}
        phone={phone}
        row={rows.find(
          (item) => item.rarity === name && item.strength_level === level
        )}
        start={start}
        saved={saved}
      />
    )
  }
  const columns: DataTableColumn<Rarity>[] = [
    {
      key: 'rarity',
      header: 'Rarity',
      rowHeader: true,
      sortable: false,
      render: (name) => <RarityLabel rarity={name} />,
      className: 'w-28'
    },
    ...levels.map((level) => ({
      key: level,
      header: level,
      sortable: false,
      align: 'center' as const,
      render: (name: Rarity) => entry(name, level)
    }))
  ]
  return (
    <DataTable
      aria-label="Global strength thresholds"
      columns={columns}
      rows={all}
      rowKey={(name) => name}
      density="compact"
      tableClassName="table-fixed"
      mobileCard={(name) => (
        <div className="space-y-2">
          <RarityLabel rarity={name} />
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
            {levels.map((level) => entry(name, level, true))}
          </div>
        </div>
      )}
    />
  )
}

export function GlobalThresholdsManager() {
  const state = useGlobalThresholds()
  const {
    list: { data, failed },
    saved,
    editing,
    refresh
  } = state
  const [rarity, setRarity] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const returning = useRef<string | null>(null)
  const filter = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    if (editing || !returning.current || !root.current || !data) return
    const entry = Array.from(
      root.current.querySelectorAll<HTMLButtonElement>('[data-entry]')
    ).find(
      (btn) =>
        btn.dataset.entry === returning.current && btn.getClientRects().length
    )
    returning.current = null
    const target = entry ?? filter.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'center' })
  }, [editing, data])
  function start(item: Threshold) {
    returning.current = locationKey(item)
    state.start(item)
  }
  if (editing) return <ThresholdEditor state={state} />
  const count = data?.filter((item) => !rarity || item.rarity === rarity).length
  return (
    <div ref={root} className="space-y-(--kit-gap)">
      <Panel>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-primary-wh40k">
                Global strength thresholds
              </h2>
              <p className="text-sm text-secondary-wh40k">
                Choose a minimum to review or edit it across all guilds.
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
              <select
                ref={filter}
                value={rarity}
                aria-label="Rarity"
                onChange={(e) => setRarity(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:flex-none sm:text-sm"
              >
                <option value="">All rarities</option>
                {RARITY_HIERARCHY.map((name) => (
                  <option value={name} key={name}>
                    {name}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                className="size-11 min-h-11 shrink-0 px-0!"
                aria-label="Refresh thresholds"
                title="Refresh thresholds"
                onClick={refresh}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          {saved && (
            <p
              role="status"
              className="rounded-md border-l-2 border-(--accent) bg-(--bg-secondary) p-2 text-sm"
            >
              {saved} saved. Cached reports can take up to 30 minutes to reflect
              changes.
            </p>
          )}
          {failed ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              Couldn’t load strength thresholds.
              <Button
                variant="outline"
                className="min-h-11 text-sm"
                onClick={refresh}
              >
                Retry thresholds
              </Button>
            </div>
          ) : !data ? (
            <p role="status" className="text-sm">
              Loading thresholds…
            </p>
          ) : !data.length ? (
            <p role="status" className="text-sm">
              No strength thresholds configured.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k">
                <strong className="text-primary-wh40k">
                  {count} of{' '}
                  {rarity
                    ? levels.length
                    : levels.length * RARITY_HIERARCHY.length}{' '}
                  set
                </strong>
                <span>A · Active</span>
                <span>P · Passive</span>
                <span>— No minimum</span>
                <span className="inline-flex items-center gap-1">
                  <NotebookPen className="size-3.5" aria-hidden="true" /> Notes
                </span>
              </div>
              <Matrix rows={data} rarity={rarity} start={start} saved={saved} />
            </>
          )}
        </div>
      </Panel>
      <details className="group rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) text-sm">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold text-primary-wh40k">
          How scoring uses these levels
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 group-open:rotate-180"
          />
        </summary>
        <div className="space-y-2 pb-3 text-secondary-wh40k">
          <p>
            Guilds can prioritize a playbook or global thresholds. When global
            thresholds apply, roster scoring uses Strong for the target rarity.
            If Strong is missing, it uses Suitable, then the lowest rank
            available.
          </p>
          <p>
            Officer briefings check Suitable for a hero’s rarity when the rank
            and threshold are known. Machines in roster scoring use the higher
            of the two ability minimums.
          </p>
        </div>
      </details>
    </div>
  )
}
