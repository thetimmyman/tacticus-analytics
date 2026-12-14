'use client'
import { useId, useRef, useState } from 'react'
import Link from 'next/link'
import {
  CircleHelp,
  SlidersHorizontal,
  Search,
  X,
  ArrowDown,
  ArrowUp
} from 'lucide-react'
import {
  type MergedRow,
  type TargetRowFilters,
  type TargetSortKey,
  type TargetStatus,
  targetCounts
} from '../model'
export type TargetFilters = Omit<TargetRowFilters, 'planSkips'> & {
  status: TargetStatus | 'all'
}
export const firstFilters: TargetFilters = {
  name: '',
  rarity: 'all',
  source: 'all',
  showPrimes: true,
  sortKey: 'tier',
  sortAsc: true,
  status: 'all'
}
const control =
  'input-wh40k min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
const button =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-medium hover:bg-(--hover-bg)'
export function TargetScope({
  all,
  change,
  season,
  canSeed,
  onSeed,
  canEdit,
  busy,
  desktopMode
}: {
  all: boolean
  change: (all: boolean) => void
  season: string
  canSeed: boolean
  onSeed: () => void
  canEdit: boolean
  busy: boolean
  desktopMode: boolean
}) {
  const [help, showHelp] = useState(false)
  const id = useId()
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-1.5">
        <h2 className="mr-auto text-base font-bold">Token targets</h2>
        {canSeed && (
          <button
            aria-haspopup="dialog"
            data-testid="targets-mutation-control"
            type="button"
            disabled={busy}
            onClick={onSeed}
            className="min-h-11 rounded-md px-2 text-sm font-semibold underline hover:bg-(--hover-bg)"
          >
            Seed from history
          </button>
        )}
        <select
          aria-label="Boss lineup"
          className={control}
          value={all ? 'all' : 'season'}
          disabled={busy}
          onChange={(e) => change(e.target.value === 'all')}
        >
          <option value="season">S{season} lineup</option>
          <option value="all">All rotations</option>
        </select>
        <button
          className="grid size-11 place-items-center rounded-lg hover:bg-(--hover-bg)"
          type="button"
          aria-label="About token targets"
          aria-expanded={help}
          aria-controls={id}
          onClick={() => showHelp(!help)}
        >
          <CircleHelp className="size-5" aria-hidden />
        </button>
      </div>
      {all && (
        <p className="text-sm text-secondary-wh40k">
          Showing all rotations.{' '}
          {canEdit
            ? 'Changes apply to season ' + season + ' unless marked shared.'
            : 'Targets are for season ' + season + '.'}
        </p>
      )}
      {desktopMode && (
        <p className="text-sm text-secondary-wh40k">
          <strong>Season {season}</strong> · Targets and actual-token
          comparisons use saved local data. Editing does not refresh live raid
          data.
        </p>
      )}
      {!canEdit && (
        <p className="text-sm text-secondary-wh40k">
          View only. Guild officers and leaders can change targets.
        </p>
      )}
      <div
        hidden={!help}
        id={id}
        className="space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-secondary-wh40k"
      >
        <p>
          A target is the number of tokens the guild expects to spend to defeat
          a boss or prime. Targets take priority over past averages in{' '}
          <Link
            className="font-semibold underline"
            href={'/player-performance?season=' + season}
          >
            player performance
          </Link>{' '}
          and{' '}
          <Link
            className="font-semibold underline"
            href={'/boss?season=' + season}
          >
            boss reports
          </Link>
          .
        </p>
        <p>
          Manual targets come from officers. Seeded targets use historical
          results. Where no estimate is available, the encounter counts as
          missing. A shared target is a fallback for seasons without their own
          value.
        </p>
        <p>
          Stage totals include visible, set targets only. Skipped primes
          contribute no tokens. A prime marked skipped in the plan stays skipped
          until its rule changes.
        </p>
      </div>
    </>
  )
}
export function TargetFiltersBar({
  scope,
  planSkips,
  visible,
  filters,
  change,
  sort
}: {
  scope: MergedRow[]
  planSkips: ReadonlySet<string>
  visible: number
  filters: TargetFilters
  change: (f: TargetFilters) => void
  sort: (key: TargetSortKey) => void
}) {
  const [expanded, show] = useState(false)
  const advancedId = useId()
  const search = useRef<HTMLInputElement>(null)
  const counts = targetCounts(scope, planSkips)
  const numbers = [
    { key: 'all', label: 'All', n: scope.length },
    { key: 'set', label: 'Set', n: counts.set },
    { key: 'missing', label: 'Missing', n: counts.missing },
    { key: 'skipped', label: 'Skipped', n: counts.skipped }
  ] as const
  const advanced = [
    !filters.showPrimes,
    filters.rarity !== 'all',
    filters.source !== 'all'
  ].filter(Boolean).length
  const filtered = advanced > 0 || !!filters.name || filters.status !== 'all'
  return (
    <>
      <div className="grid min-w-0 items-center gap-(--kit-gap) @min-[55rem]/targets:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div
          role="group"
          aria-label="Filter by target status"
          className="grid grid-cols-4 gap-0.5 rounded-xl border border-(--card-border) bg-(--surface-well) p-1"
        >
          {numbers.map(({ key, label, n }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filters.status === key}
              className="no-transition flex min-h-11 flex-col items-center justify-center gap-x-2 rounded-lg border border-transparent text-xs font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] sm:flex-row sm:text-sm"
              onClick={() =>
                change({
                  ...filters,
                  status: filters.status === key ? 'all' : key
                })
              }
            >
              {label} <strong className="text-base tabular-nums">{n}</strong>
            </button>
          ))}
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-3.5 left-2.5 size-4 text-secondary-wh40k"
              aria-hidden
            />
            <input
              ref={search}
              aria-label="Find boss or prime"
              type="search"
              value={filters.name}
              placeholder="Boss or prime"
              className="input-wh40k min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) py-2 pr-2 pl-8 text-sm text-primary-wh40k placeholder:text-secondary-wh40k"
              onChange={(e) => change({ ...filters, name: e.target.value })}
            />
          </div>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={advancedId}
            className={button}
            onClick={() => show(!expanded)}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filters{advanced ? ' (' + advanced + ')' : ''}
          </button>
          {filtered && (
            <button
              className={button}
              type="button"
              aria-label="Clear filters"
              onClick={() => {
                change({
                  ...firstFilters,
                  sortKey: filters.sortKey,
                  sortAsc: filters.sortAsc
                })
                search.current?.focus()
              }}
            >
              <X className="size-4" aria-hidden />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
          <span
            role="status"
            className="text-xs text-secondary-wh40k tabular-nums max-sm:sr-only"
          >
            {visible} of {scope.length} encounters
          </span>
        </div>
      </div>
      <div id={advancedId} hidden={!expanded}>
        <div className="grid grid-cols-2 items-end gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-xs sm:grid-cols-4">
          <label className="grid min-w-0 gap-1">
            Rarity
            <select
              className={control}
              value={filters.rarity}
              onChange={(e) =>
                change({
                  ...filters,
                  rarity: e.target.value as TargetFilters['rarity']
                })
              }
            >
              <option value="all">All rarities</option>
              <option>Legendary</option>
              <option>Mythic</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1">
            Source
            <select
              className={control}
              value={filters.source}
              onChange={(e) =>
                change({
                  ...filters,
                  source: e.target.value as TargetFilters['source']
                })
              }
            >
              <option value="all">All sources</option>
              <option value="officer_manual">Manual</option>
              <option value="historical_seed">Seeded</option>
              <option value="unset">Unset</option>
            </select>
          </label>
          <div className="col-span-2 flex min-w-0 items-end gap-1 sm:col-span-1">
            <label className="grid min-w-0 flex-1 gap-1">
              Sort by
              <select
                className={control}
                value={filters.sortKey}
                onChange={(e) => sort(e.target.value as TargetSortKey)}
              >
                <option value="tier">Tier</option>
                <option value="boss">Boss</option>
                <option value="encounter">Encounter</option>
                <option value="target">Tokens</option>
                <option value="source">Source</option>
                <option value="updated">Updated</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => sort(filters.sortKey)}
              aria-label={
                filters.sortAsc
                  ? 'Ascending. Sort descending'
                  : 'Descending. Sort ascending'
              }
              className={button}
            >
              {filters.sortAsc ? (
                <ArrowUp className="size-4" aria-hidden />
              ) : (
                <ArrowDown className="size-4" aria-hidden />
              )}
            </button>
          </div>
          <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm sm:col-span-1">
            <input
              type="checkbox"
              className="size-4 accent-(--accent)"
              checked={filters.showPrimes}
              onChange={(e) =>
                change({ ...filters, showPrimes: e.target.checked })
              }
            />
            Show primes
          </label>
        </div>
      </div>
    </>
  )
}
