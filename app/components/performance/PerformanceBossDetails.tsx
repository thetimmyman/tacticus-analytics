'use client'
import { useRef, useState } from 'react'
import {
  DataTable,
  type DataTableColumn,
  type SortDirection
} from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { formatNumber } from '@/app/lib/utils/number-format'
import { signed } from './performance-display'
import type {
  BossPerformanceFilter,
  CompareMode,
  PreparedPerformanceBossStat
} from '@/app/components/performance/types'

interface PerformanceBossDetailsProps {
  showBossDetail: boolean
  bossDetailTypes: string[]
  bossDetailSearch: string
  onBossDetailSearchChange: (value: string) => void
  selectedBossType: string
  onSelectedBossTypeChange: (value: string) => void
  bossPerformanceFilter: BossPerformanceFilter
  onBossPerformanceFilterChange: (value: BossPerformanceFilter) => void
  bossMinBattles: number
  onBossMinBattlesChange: (value: number) => void
  displayedBossStats: PreparedPerformanceBossStat[]
  totalBossRows: number
  hasBossFiltersActive: boolean
  resetBossDetailFilters: () => void
  compareMode: CompareMode
  hasCluster?: boolean
}

export function PerformanceBossDetails({
  showBossDetail,
  bossDetailTypes,
  bossDetailSearch,
  onBossDetailSearchChange,
  selectedBossType,
  onSelectedBossTypeChange,
  bossPerformanceFilter,
  onBossPerformanceFilterChange,
  bossMinBattles,
  onBossMinBattlesChange,
  displayedBossStats,
  totalBossRows,
  hasBossFiltersActive,
  resetBossDetailFilters,
  compareMode,
  hasCluster = true
}: PerformanceBossDetailsProps) {
  if (!showBossDetail) return null
  if (!totalBossRows)
    return (
      <p
        role="status"
        className="rounded-xl border border-(--card-border) p-(--kit-pad) text-sm text-secondary-wh40k"
      >
        No boss battles reported for these rarities. Try another selection.
      </p>
    )
  const more =
    Number(bossPerformanceFilter !== 'all') +
    Number(bossMinBattles > 0) +
    Number(selectedBossType !== 'all')
  const cluster = hasCluster && compareMode.startsWith('cluster')
  const benchmark = cluster ? 'cluster' : 'guild'
  return (
    <section
      className="space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k"
      aria-label="Battle results by encounter"
    >
      <FilterBar
        inlineSearch
        secondaryInlineOnWide
        secondaryLabel="Refine"
        activeCount={hasBossFiltersActive ? 1 + more : 0}
        activeSecondaryCount={more}
        onReset={resetBossDetailFilters}
        resultCount={
          displayedBossStats.length +
          ' of ' +
          totalBossRows +
          ' results · Compared with ' +
          benchmark
        }
        search={
          <input
            type="search"
            className={input + ' flex-1 basis-32'}
            value={bossDetailSearch}
            aria-label="Find a player or boss"
            placeholder="Player or boss"
            onChange={(e) => onBossDetailSearchChange(e.target.value)}
          />
        }
        secondaryFilters={
          <>
            <select
              aria-label="Encounter type"
              value={selectedBossType}
              onChange={(e) => onSelectedBossTypeChange(e.target.value)}
              className={input + ' flex-1 basis-44'}
            >
              <option value="all">All encounters</option>
              {bossDetailTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <select
              aria-label="Performance"
              className={input + ' flex-1 basis-40'}
              value={bossPerformanceFilter}
              onChange={(e) =>
                onBossPerformanceFilterChange(
                  e.target.value as BossPerformanceFilter
                )
              }
            >
              <option value="all">All results</option>
              <option value="positive">At or above average</option>
              <option value="negative">Below average</option>
            </select>
            <select
              aria-label="Minimum battles"
              className={input + ' flex-1 basis-32'}
              value={bossMinBattles}
              onChange={(e) => onBossMinBattlesChange(Number(e.target.value))}
            >
              <option value={0}>All battles</option>
              {[2, 3, 5].map((count) => (
                <option key={count} value={count}>
                  {count}+ battles
                </option>
              ))}
            </select>
          </>
        }
      />
      <Results
        key={benchmark}
        rows={displayedBossStats}
        cluster={cluster}
        hasCluster={hasCluster}
        selection={JSON.stringify([
          bossDetailSearch,
          selectedBossType,
          bossPerformanceFilter,
          bossMinBattles,
          totalBossRows
        ])}
      />
    </section>
  )
}

const input =
  'h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-base text-primary-wh40k sm:text-sm'
type Result = PreparedPerformanceBossStat & {
  encounterLabel?: string
  portrait?: string
  user_id?: string | null
}
type SortKey =
  | 'displayName'
  | 'boss_name'
  | 'player_avg'
  | 'battle_count'
  | 'weighted_contribution'
  | 'vs_cluster_pct'
  | 'vs_guild_pct'

function identity(row: Result) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-left">
      <span aria-hidden className="shrink-0">
        <BossPortrait
          bossName={row.portrait || row.boss_name}
          size="small"
          variant="thumbnail"
        />
      </span>
      <div className="min-w-0 wrap-anywhere">
        <p className="text-sm font-semibold text-primary-wh40k">
          {row.boss_name}
        </p>
        <p className="text-xs text-secondary-wh40k">
          {row.encounterLabel ?? row.detailType}
        </p>
      </div>
    </div>
  )
}
function percentage(value: number) {
  return Number.isFinite(value) ? Number(value.toFixed(2)) + '%' : '—'
}

function Results({
  rows,
  cluster,
  hasCluster,
  selection
}: {
  rows: Result[]
  cluster: boolean
  hasCluster: boolean
  selection: string
}) {
  const active = cluster ? 'vs_cluster_pct' : 'vs_guild_pct'
  const [sort, sortBy] = useState<{ key: SortKey; direction: SortDirection }>({
    key: active,
    direction: 'desc'
  })
  const [page, setPage] = useState({ selection, index: 0 })
  const start = useRef<HTMLDivElement>(null)
  const direction = sort.direction === 'asc' ? 1 : -1
  const ordered = [...rows].sort((a, b) => {
    const left = a[sort.key],
      right = b[sort.key]
    if (left == null || right == null)
      return left === right ? 0 : left == null ? 1 : -1
    if (typeof left === 'string' || typeof right === 'string')
      return direction * String(left).localeCompare(String(right))
    return direction * (left - right)
  })
  const last = Math.max(0, Math.ceil(rows.length / 10) - 1)
  const current = page.selection === selection ? Math.min(page.index, last) : 0
  const visible = ordered.slice(current * 10, current * 10 + 10)
  const move = (index: number) => {
    setPage({ selection, index })
    start.current?.focus({ preventScroll: true })
    start.current?.scrollIntoView({ block: 'start' })
  }
  const showShare = rows.some((row) =>
    Number.isFinite(row.weighted_contribution)
  )
  const avg = (row: Result) =>
    Number.isFinite(row.player_avg) ? formatNumber(row.player_avg) : '—'
  const score = (row: Result, key: 'vs_guild_pct' | 'vs_cluster_pct') => (
    <span
      className={
        key === active ? 'font-bold text-primary-wh40k' : 'text-secondary-wh40k'
      }
    >
      {signed(row[key])}
    </span>
  )
  const columns: DataTableColumn<Result, SortKey>[] = [
    {
      key: 'displayName',
      header: 'Player',
      render: (row) => (
        <span className="font-medium text-primary-wh40k wrap-anywhere">
          {row.displayName}
        </span>
      )
    },
    {
      key: 'boss_name',
      header: 'Encounter',
      render: identity,
      className: 'min-w-44'
    },
    {
      key: 'battle_count',
      header: 'Battles',
      align: 'right',
      render: (row) => row.battle_count
    },
    { key: 'player_avg', header: 'Avg. damage', align: 'right', render: avg }
  ]
  if (showShare)
    columns.push({
      key: 'weighted_contribution',
      header: 'Contribution',
      align: 'right',
      render: (row) => percentage(row.weighted_contribution)
    })
  columns.push({
    key: 'vs_guild_pct',
    header: 'Vs guild',
    align: 'right',
    render: (row) => score(row, 'vs_guild_pct')
  })
  if (hasCluster)
    columns.push({
      key: 'vs_cluster_pct',
      header: 'Vs cluster',
      align: 'right',
      render: (row) => score(row, 'vs_cluster_pct')
    })
  if (!rows.length)
    return (
      <p className="py-4 text-sm text-secondary-wh40k">
        No matching battles. Reset filters to see all encounters.
      </p>
    )
  return (
    <div ref={start} tabIndex={-1} className="min-w-0 space-y-2 rounded-xl">
      <DataTable<Result, SortKey>
        rows={visible}
        columns={columns}
        sort={sort}
        externallySorted
        onSortChange={(next) => {
          sortBy(next)
          setPage({ selection, index: 0 })
        }}
        density="compact"
        rowKey={(row) =>
          JSON.stringify([
            row.user_id || row.userId || row.player_id || row.displayName,
            row.boss_name,
            row.encounterLabel,
            row.detailType,
            row.tier,
            visible.indexOf(row)
          ])
        }
        mobileCard={(row) => (
          <div className="space-y-2 tabular-nums">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-1">
              {identity(row)}
              <p className="min-w-0 text-sm font-medium wrap-anywhere">
                {row.displayName}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-sm sm:grid-cols-4">
              {columns.slice(2).map((col) => (
                <div key={col.key} className="min-w-0">
                  <dt className="text-xs text-secondary-wh40k">{col.header}</dt>
                  <dd className="font-semibold wrap-anywhere">
                    {col.render(row)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      />
      {last > 0 && (
        <nav
          aria-label="Encounter pages"
          className="flex flex-wrap items-center justify-between gap-1 text-sm"
        >
          <button
            type="button"
            disabled={current === 0}
            className={pageButton}
            onClick={() => move(current - 1)}
          >
            Previous
          </button>
          <span role="status" className="tabular-nums">
            {current + 1} of {last + 1}
          </span>
          <button
            type="button"
            disabled={current === last}
            className={pageButton}
            onClick={() => move(current + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  )
}
const pageButton =
  'min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg) disabled:opacity-60'
