'use client'

import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import {
  Button,
  DataTable,
  EmptyState,
  type DataTableColumn
} from '@tacticus/ui-kit'
import type { TeamComposition } from '@tacticus/app-core/meta-analysis.types'
import { MultiTeamComparison } from './MultiTeamComparison'
import {
  Category,
  Damage,
  Stability,
  Measures,
  TeamLineup,
  unitLabel,
  measured
} from './TeamMeasures'
import {
  categoryLabels,
  inCategories,
  reportedCount,
  variation
} from '../_utils/analysis'
import type { BossAnalysis } from '../_types'

interface Props {
  analysis: BossAnalysis
  selectedMetaTeams: Set<string>
  onRetry: () => void
  onClear: () => void
}
type Entry = { team: TeamComposition; rank: number }
const rank = ({ rank }: Entry) => (
  <span className="font-bold text-secondary-wh40k tabular-nums">#{rank}</span>
)
const columns: DataTableColumn<Entry>[] = [
  { key: 'rank', header: 'Rank', sortable: false, render: rank },
  {
    key: 'team',
    header: 'Lineup',
    rowHeader: true,
    sortable: false,
    className: 'max-w-80 min-w-56',
    render: ({ team }) => (
      <div className="space-y-1.5">
        <Category team={team} />
        <TeamLineup team={team} />
      </div>
    )
  },
  {
    key: 'damage',
    header: 'Avg. damage',
    sortable: false,
    align: 'right',
    render: ({ team }) => <Damage team={team} />
  },
  {
    key: 'count',
    header: 'Battles',
    align: 'right',
    sortable: false,
    render: ({ team }) => measured(team.battlesCount)
  },
  {
    key: 'min',
    header: 'Min.',
    align: 'right',
    sortable: false,
    render: ({ team }) => measured(team.observed?.minimum)
  },
  {
    key: 'max',
    header: 'Max.',
    align: 'right',
    sortable: false,
    render: ({ team }) => measured(team.maxDamage > 0 ? team.maxDamage : null)
  },
  {
    key: 'stability',
    header: 'Stability',
    align: 'right',
    sortable: false,
    render: ({ team }) => <Stability team={team} />
  },
  {
    key: 'players',
    header: 'Players',
    align: 'right',
    sortable: false,
    render: ({ team }) => measured(reportedCount(team, 'players'))
  },
  {
    key: 'guilds',
    header: 'Guilds',
    align: 'right',
    sortable: false,
    render: ({ team }) => measured(reportedCount(team, 'guilds'))
  }
]
const pageSize = 10
function ordered(
  rows: TeamComposition[],
  filters: Set<string>,
  query: string,
  sort: string
) {
  const term = query.trim().toLowerCase()
  return rows
    .map((team, index) => ({ team, rank: index + 1 }))
    .filter(
      ({ team }) =>
        inCategories(team, filters) &&
        (!term ||
          [unitLabel(team), ...categoryLabels(team)].some((label) =>
            label.toLowerCase().includes(term)
          ))
    )
    .sort((a, b) => {
      if (sort === 'average')
        return b.team.avgDamage - a.team.avgDamage || a.rank - b.rank
      if (sort === 'battles')
        return b.team.battlesCount - a.team.battlesCount || a.rank - b.rank
      if (sort === 'variation')
        return (
          (variation(a.team) ?? Infinity) - (variation(b.team) ?? Infinity) ||
          a.rank - b.rank
        )
      return a.rank - b.rank
    })
}
export function BossAnalysisPanel({
  analysis,
  selectedMetaTeams,
  onRetry,
  onClear
}: Props) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('p90')
  const [position, setPosition] = useState({ page: 1, scope: '' })
  const start = useRef<HTMLDivElement>(null)
  const { compositions, loading, source } = analysis
  const failed = source === 'fallback-error' || !!analysis.error
  const rows = ordered(compositions, selectedMetaTeams, search, sort)
  const pages = Math.ceil(rows.length / pageSize)
  const scope = JSON.stringify([search, sort, [...selectedMetaTeams]])
  const page =
    position.scope === scope ? Math.max(1, Math.min(position.page, pages)) : 1
  const offset = (page - 1) * pageSize
  const visible = rows.slice(offset, offset + pageSize)
  const reset = () => {
    setSearch('')
    setSort('p90')
    onClear()
  }
  const changePage = (next: number, returnToStart: boolean) => {
    setPosition({ scope, page: next })
    if (returnToStart) {
      start.current?.focus({ preventScroll: true })
      start.current?.scrollIntoView({ block: 'start' })
    }
  }
  const pager = (bottom: boolean) =>
    pages > 1 && (
      <nav
        aria-label={bottom ? 'More lineups' : 'Lineup pages'}
        className="flex flex-wrap items-center justify-center gap-2"
      >
        <button
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 text-sm font-semibold disabled:opacity-50 enabled:hover:inset-ring-1"
          type="button"
          aria-label="Previous page"
          disabled={page === 1}
          onClick={() => changePage(page - 1, bottom)}
        >
          <ChevronLeft aria-hidden className="size-4" />
          <span className="hidden sm:inline">Previous</span>
        </button>
        <span className="text-sm font-medium tabular-nums">
          Page {page} of {pages}
        </span>
        <button
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 text-sm font-semibold disabled:opacity-50 enabled:hover:inset-ring-1"
          type="button"
          aria-label="Next page"
          disabled={page === pages}
          onClick={() => changePage(page + 1, bottom)}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </nav>
    )

  if (loading && !compositions.length)
    return (
      <p role="status" className="p-(--kit-pad) text-sm">
        Loading lineups…
      </p>
    )
  if (source === 'fallback-disabled')
    return (
      <EmptyState title="Meta analysis is currently disabled">
        Lineups will appear here when analysis is enabled.
      </EmptyState>
    )
  if (!failed && !compositions.length)
    return (
      <EmptyState title="No qualifying lineups">
        Try another boss or prime. A lineup needs at least 10 battles here.
      </EmptyState>
    )
  return (
    <>
      {failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad) text-sm"
        >
          <p>
            {compositions.length
              ? 'Couldn’t refresh this encounter. Showing the last available lineups.'
              : 'Couldn’t load lineups for this encounter.'}
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 text-sm"
            disabled={loading}
            onClick={onRetry}
          >
            Retry lineups
          </Button>
        </div>
      )}
      {compositions.length > 0 && (
        <>
          <div className="space-y-2 p-(--kit-pad)">
            <MultiTeamComparison rows={compositions} />
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-0 flex-1 basis-32">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                  aria-hidden
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search lineups"
                  placeholder="Search teams"
                  className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-10! text-base text-(--input-text) sm:text-sm"
                />
              </label>
              <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
                <span className="max-sm:sr-only">Sort by</span>
                <select
                  aria-label="Sort by"
                  className="min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base text-(--input-text) max-sm:[--select-arrow-space:1.5rem] max-sm:[background-size:16px_16px] max-sm:[background-position:right_4px_center] sm:text-sm"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="p90">P90</option>
                  <option value="average">Average</option>
                  <option value="battles">Battles</option>
                  <option value="variation">Variation</option>
                </select>
              </label>
              {!!search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:inset-ring-1"
                >
                  Clear search
                </button>
              )}
            </div>
            <div
              ref={start}
              tabIndex={-1}
              className="flex scroll-mt-20 flex-wrap items-center justify-between gap-2 rounded-lg"
            >
              <p
                role="status"
                className="text-xs text-secondary-wh40k sm:text-sm"
              >
                {loading
                  ? 'Refreshing lineups…'
                  : (visible.length
                      ? offset + 1 + '–' + (offset + visible.length)
                      : '0') +
                    ' of ' +
                    rows.length +
                    (rows.length === compositions.length ? '' : ' matched')}
              </p>
              {pager(false)}
            </div>
          </div>
          {rows.length > 0 ? (
            <DataTable
              aria-label="Encounter lineups"
              columns={columns}
              density="compact"
              rows={visible}
              tableFrom="xl"
              rowKey={(row) => row.team.compositionKey + '-' + row.rank}
              stickyFirstColumn={false}
              mobileCard={(row) => (
                <article className="grid min-w-0 gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-sm">
                    {rank(row)}
                    <Category team={row.team} />
                  </div>
                  <TeamLineup team={row.team} />
                  <Measures team={row.team} expanded />
                </article>
              )}
            />
          ) : (
            <EmptyState title="No matching lineups">
              <p>Try a different hero or category.</p>
              <Button
                className="mt-2 min-h-11 text-sm"
                type="button"
                variant="outline"
                onClick={reset}
              >
                Clear lineup filters
              </Button>
            </EmptyState>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad)">
            <p className="max-w-prose text-xs leading-relaxed text-secondary-wh40k">
              Ranks follow P90 damage, then battle count. Up to 50 lineups per
              encounter. A dash means that measure is unavailable.
            </p>
            {pager(true)}
          </div>
        </>
      )}
    </>
  )
}
