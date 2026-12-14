'use client'

import { useId, useRef } from 'react'
import { sorts, displayDamage, present, hasPublicStats } from '../explore-model'
import { isGuildUuid } from '@/app/lib/format/guild'
import { RefreshCw, Search } from 'lucide-react'

import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import { FilterBar } from '@/app/components/ui/FilterBar'
import type { GuildData } from '../types'

interface GuildFilterPanelProps {
  searchQuery: string
  onSearchChange: (query: string) => void
  selectedCluster: string
  onClusterChange: (cluster: string) => void
  clusters: string[]
  sortBy: string
  onSortChange: (sort: string) => void
  availableRarities: Rarity[]
  selectedRarities: Rarity[]
  defaultRarities: Rarity[]
  rarityCounts?: Partial<Record<Rarity, number>>
  onRarityChange: (rarities: Rarity[]) => void
  onRarityReset: () => void
  /** Clears search, cluster and rarity together. */
  onResetFilters: () => void
  lastRefreshed: Date | null
  error?: string | null
  hasMounted: boolean
  refreshing: boolean
  onRefresh: () => void
  quickCount?: number
  onCompareFirst?: () => void
  showSkeletons: boolean
  filteredGuilds: GuildData[]
  guilds: GuildData[]
}

const SELECT_CLASS =
  'min-h-11 min-w-0 w-full max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm text-primary-wh40k disabled:opacity-60 max-sm:[--select-arrow-space:1.5rem] max-sm:[background-size:16px_16px] max-sm:[background-position:right_4px_center]'

const sameRarities = (a: Rarity[], b: Rarity[]) =>
  a.length === b.length && a.every((rarity) => b.includes(rarity))

export function GuildFilterPanel({
  searchQuery,
  onSearchChange,
  selectedCluster,
  onClusterChange,
  clusters,
  sortBy,
  onSortChange,
  availableRarities,
  selectedRarities,
  defaultRarities,
  rarityCounts,
  onRarityChange,
  onRarityReset,
  onResetFilters,
  lastRefreshed,
  error = null,
  hasMounted,
  refreshing,
  onRefresh,
  quickCount = 0,
  onCompareFirst,
  showSkeletons,
  filteredGuilds,
  guilds
}: GuildFilterPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const searchId = useId()
  const clusterId = useId()
  const sortId = useId()

  const matched =
    searchQuery.trim() || selectedCluster !== 'all'
      ? filteredGuilds
      : guilds.filter(hasPublicStats)
  const seasons = new Set(matched.map((item) => item.season).filter(Boolean))
  const season = seasons.size > 1 ? 'Mixed' : seasons.values().next().value
  const comparable =
    filteredGuilds.length > 0 &&
    !!filteredGuilds[0]?.season &&
    filteredGuilds.every((g) => g.season === filteredGuilds[0]?.season)
  const custom =
    selectedRarities.length > 0 &&
    !sameRarities(selectedRarities, defaultRarities)
  const activeCount = [
    custom,
    searchQuery,
    selectedCluster !== 'all',
    sortBy !== 'ranking'
  ].filter(Boolean).length
  const names = new Map(
    guilds.map((row) => [row.cluster_code, row.cluster_name])
  )
  const approximate = filteredGuilds.some((row) => row.isObfuscated)
  const damage = filteredGuilds.reduce(
    (total, row) => total + row.total_damage,
    0
  )
  const raiders = filteredGuilds.reduce(
    (total, row) => total + row.active_players,
    0
  )
  const loading = showSkeletons || (!!error && !guilds.length)
  return (
    <div
      ref={panelRef}
      role="group"
      aria-label="Guild filters"
      tabIndex={-1}
      className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
    >
      <FilterBar
        inlineSearch
        search={
          <div className="relative min-w-0 flex-[2_1_16rem] max-sm:basis-full">
            <label htmlFor={searchId} className="sr-only">
              Search guilds, clusters, or codes and tags
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
              aria-hidden="true"
            />
            <input
              id={searchId}
              type="text"
              placeholder="Guild, tag or cluster"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              disabled={showSkeletons}
              className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) py-2 pr-2 pl-10 text-base text-primary-wh40k placeholder:text-secondary-wh40k disabled:opacity-60 sm:text-sm"
            />
          </div>
        }
        primaryFilters={
          <div className="grid min-w-0 flex-[2_1_18rem] grid-cols-2 items-center gap-2 max-sm:basis-full">
            <div className="min-w-0">
              <label htmlFor={clusterId} className="sr-only">
                Cluster
              </label>
              <select
                id={clusterId}
                value={selectedCluster}
                onChange={(e) => onClusterChange(e.target.value)}
                disabled={showSkeletons}
                className={SELECT_CLASS}
              >
                <option value="all">All clusters</option>
                {selectedCluster !== 'all' &&
                  !clusters.includes(selectedCluster) && (
                    <option value={selectedCluster}>Cluster unavailable</option>
                  )}
                {clusters.map((cluster) => {
                  const name = names.get(cluster)
                  const display =
                    name && !isGuildUuid(name)
                      ? name
                      : isGuildUuid(cluster)
                        ? 'Cluster'
                        : cluster
                  return (
                    <option key={cluster} value={cluster}>
                      {cluster === 'Independent'
                        ? 'Independent'
                        : display +
                          (display !== cluster && !isGuildUuid(cluster)
                            ? ' (' + cluster + ')'
                            : '')}
                    </option>
                  )
                })}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor={sortId} className="sr-only">
                Sort by
              </label>
              <select
                id={sortId}
                className={SELECT_CLASS}
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                disabled={showSkeletons}
              >
                {Object.entries(sorts).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        }
        secondaryLabel="Rarity"
        secondaryOpenOnWide
        secondaryFilters={
          showSkeletons ? (
            <div
              aria-hidden="true"
              className="h-11 w-full animate-pulse rounded-lg bg-(--hover-bg)"
            />
          ) : (
            <RarityFilterControls
              availableRarities={availableRarities}
              selectedRarities={selectedRarities}
              defaultRarities={defaultRarities}
              onChange={onRarityChange}
              onReset={onRarityReset}
              counts={rarityCounts}
              label="Boss hits"
              hideIfSingle={false}
            />
          )
        }
        activeSecondaryCount={custom ? 1 : 0}
        activeCount={activeCount}
        onReset={() => {
          onResetFilters()
          panelRef.current?.focus({ preventScroll: true })
        }}
        actions={
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {onCompareFirst && quickCount > 1 && (
              <button
                type="button"
                className={
                  'min-h-11 rounded-lg border border-(--accent) px-2 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg) ' +
                  (activeCount ? 'max-sm:hidden' : '')
                }
                title="Compare the first guilds on this page"
                aria-haspopup="dialog"
                onClick={onCompareFirst}
              >
                Compare first {quickCount}
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh data"
              disabled={refreshing || showSkeletons}
              title="Refresh data"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-60"
            >
              <RefreshCw
                aria-hidden="true"
                className={'size-4 ' + (refreshing ? 'animate-spin' : '')}
              />
              <span className="max-sm:hidden">
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </span>
            </button>
          </div>
        }
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-(--card-border) pt-2">
          <dl
            aria-live="polite"
            className="grid min-w-0 flex-1 grid-cols-4 gap-1 text-secondary-wh40k sm:max-w-2xl sm:gap-3"
          >
            {[
              ['Season', season || '—'],
              ['Guilds', present(filteredGuilds.length)],
              ['Raiders', comparable ? present(raiders) : '—'],
              ['Damage', comparable ? displayDamage(damage, approximate) : '—']
            ].map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                  {key}
                </dt>
                <dd
                  data-testid={key === 'Season' ? 'explore-season' : undefined}
                  className="mt-0.5 font-mono text-sm font-bold wrap-anywhere text-primary-wh40k tabular-nums sm:text-lg"
                >
                  {loading ? '—' : value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="text-xs text-secondary-wh40k max-sm:basis-full">
            {error ? (
              lastRefreshed ? (
                <>
                  Last successful update:{' '}
                  {hasMounted ? lastRefreshed.toLocaleTimeString() : '\u2014'}{' '}
                  (refresh failed)
                </>
              ) : (
                'Last updated: \u2014 (load failed)'
              )
            ) : (
              <>
                Last updated:{' '}
                {lastRefreshed && hasMounted
                  ? lastRefreshed.toLocaleTimeString()
                  : '\u2014'}
              </>
            )}
          </div>
        </div>
        {!comparable && filteredGuilds.length > 0 && (
          <p className="text-xs text-secondary-wh40k">
            Totals and bars require snapshots from the same known season.
          </p>
        )}
        {approximate && (
          <p className="text-xs text-secondary-wh40k">
            ~ includes approximate damage shared by guilds.
          </p>
        )}
      </FilterBar>
    </div>
  )
}
