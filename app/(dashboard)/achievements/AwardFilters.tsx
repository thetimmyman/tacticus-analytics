import { useRef } from 'react'
import { ChartNoAxesColumn, ChevronDown, Search } from 'lucide-react'
import type { AwardCollection } from '@/app/lib/achievements/collection'
import { FilterBar } from '@/app/components/ui/FilterBar'
import {
  findAwards,
  matchesProgress,
  number,
  percent,
  selectClass,
  type AwardProgress,
  type ProgressFilter,
  type SortMode
} from './award-progress'

export const startingFilters = {
  category: 'all',
  search: '',
  status: 'all' as ProgressFilter,
  sort: 'closest' as SortMode
}
type Filters = typeof startingFilters
const states: [ProgressFilter, string][] = [
  ['all', 'All series'],
  ['progress', 'In progress'],
  ['unlocked', 'Unlocked'],
  ['maxed', 'Maxed'],
  ['locked', 'Locked']
]

export function AwardFilters({
  filters,
  change,
  rows,
  categories,
  matched
}: {
  filters: Filters
  change: (patch: Partial<Filters>) => void
  rows: AwardProgress[]
  categories: AwardCollection['categories']
  matched: number
}) {
  const { search, status, category, sort } = filters
  const searchBox = useRef<HTMLInputElement>(null)
  const breakdown = useRef<HTMLDetailsElement>(null)
  const totals = categories.map((item) => {
    const series = rows.filter((r) => r.series.category === item.key)
    const earned = series.reduce((n, r) => n + r.series.unlockedTiers, 0)
    const total = series.reduce((n, r) => n + r.series.totalTiers, 0)
    return { ...item, earned, total }
  })
  const active = [
    search.trim() !== '',
    status !== 'all',
    category !== 'all',
    sort !== 'closest'
  ].filter(Boolean).length
  const eligible = findAwards(
    rows.filter(
      (row) => category === 'all' || row.series.category === category
    ),
    search
  )
  const field =
    selectClass +
    ' grow basis-32 max-sm:pl-2 max-sm:[--select-arrow-space:1.6rem] max-sm:[background-size:16px_16px] max-sm:[background-position:right_4px_center]'
  return (
    <FilterBar
      inlineSearch
      activeCount={active}
      onReset={() => {
        change(startingFilters)
        searchBox.current?.focus()
      }}
      search={
        <label className="relative min-w-0 grow-[2] basis-36 md:basis-56">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
          />
          <input
            ref={searchBox}
            aria-label="Search achievements"
            type="search"
            placeholder="Find an award"
            className={selectClass + ' w-full pl-9!'}
            value={search}
            onChange={(e) => change({ search: e.target.value })}
          />
        </label>
      }
      secondaryInlineOnWide
      secondaryLabel="Filters"
      activeSecondaryCount={active - Number(Boolean(search.trim()))}
      secondaryFilters={
        <>
          <select
            aria-label="Category"
            className={selectClass + ' grow basis-full md:basis-44'}
            value={category}
            onChange={(e) => change({ category: e.target.value })}
          >
            <option value="all">All categories</option>
            {totals.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Progress"
            className={field}
            value={status}
            onChange={(e) =>
              change({ status: e.target.value as ProgressFilter })
            }
          >
            {states.map(([value, label]) => (
              <option key={value} value={value}>
                {label} (
                {eligible.filter((r) => matchesProgress(r, value)).length})
              </option>
            ))}
          </select>
          <select
            aria-label="Sort series"
            className={field}
            value={sort}
            onChange={(e) => change({ sort: e.target.value as SortMode })}
          >
            <option value="closest">Closest first</option>
            <option value="recent">Recent unlocks</option>
            <option value="points">Most points</option>
            <option value="name">Name A–Z</option>
          </select>
        </>
      }
    >
      {(status !== 'all' || category !== 'all' || sort !== 'closest') && (
        <p className="text-xs font-medium text-secondary-wh40k sm:hidden">
          {[
            categories.find((c) => c.key === category)?.label,
            status !== 'all' ? states.find((s) => s[0] === status)?.[1] : null,
            sort === 'name'
              ? 'A–Z'
              : sort === 'recent'
                ? 'Recent unlocks'
                : sort === 'points'
                  ? 'Most points'
                  : null
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      <div className="relative min-w-0">
        <p
          className="absolute top-0 left-0 inline-flex min-h-11 items-center text-xs tabular-nums text-secondary-wh40k sm:text-sm"
          aria-live="polite"
          aria-atomic="true"
        >
          {matched} of {rows.length} series
        </p>
        <details ref={breakdown} className="group">
          <summary className="ml-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-md text-sm font-semibold text-primary-wh40k hover:underline">
            <ChartNoAxesColumn aria-hidden className="size-4 max-sm:hidden" />
            Category totals
            <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
          </summary>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-2 pb-2">
            {totals.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={category === item.key}
                className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-left hover:bg-(--hover-bg) aria-pressed:border-(--accent)"
                onClick={() => {
                  change({ category: item.key === category ? 'all' : item.key })
                  if (breakdown.current) {
                    breakdown.current.open = false
                    breakdown.current.querySelector('summary')?.focus()
                  }
                }}
              >
                <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2 text-sm font-semibold text-primary-wh40k">
                  {item.label}
                  <span className="text-xs tabular-nums text-secondary-wh40k">
                    {number(item.earned)} / {number(item.total)}
                  </span>
                </span>
                <span
                  aria-hidden
                  className="h-1.5 w-full overflow-hidden rounded-full bg-(--bg-secondary)"
                >
                  <span
                    className="block h-full rounded-full bg-(--accent)"
                    style={{ width: percent(item.earned, item.total) + '%' }}
                  />
                </span>
                <span className="text-xs text-secondary-wh40k">
                  {item.description}
                </span>
              </button>
            ))}
          </div>
        </details>
      </div>
    </FilterBar>
  )
}
