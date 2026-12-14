'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { PageHeader } from '@tacticus/ui-kit'
import { CompareGuilds, useGuildComparison } from './components/CompareGuilds'
import {
  hasPublicStats,
  maxComparison,
  pageForSize,
  pageSizes
} from './explore-model'
import { AlertCircle, Trophy } from 'lucide-react'
import { useGuildData, useRaritySelection, useGuildFiltering } from './hooks'
import {
  GuildCardSkeleton,
  SKELETON_CARD_COUNT
} from './components/GuildCardSkeleton'
import { GuildCard } from './components/GuildCard'
import { GuildFilterPanel } from './components/GuildFilterPanel'
import { PaginationControls } from './components/PaginationControls'
import type { ExploreContentProps } from './types'

export default function ExploreContent(_props: ExploreContentProps) {
  const hasMounted = useHasMounted()
  const {
    guilds,
    loading,
    refreshing,
    error = null,
    lastRefreshed,
    handleManualRefresh
  } = useGuildData()
  const {
    selectedRarities,
    defaultRarities,
    availableRarities,
    customRarity,
    handleRarityChange,
    handleRarityReset
  } = useRaritySelection(guilds)
  const {
    selectedCluster,
    setSelectedCluster,
    sortBy,
    handleSortChange,
    expandedGuild,
    toggleGuildExpansion,
    searchQuery,
    setSearchQuery,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    clusters,
    filteredGuilds,
    sortedGuilds,
    totalPages,
    startIndex,
    endIndex,
    paginatedGuilds
  } = useGuildFiltering(guilds)

  const handleResetFilters = useCallback(() => {
    setSearchQuery('')
    setSelectedCluster('all')
    handleRarityReset()
    handleSortChange('ranking')
  }, [setSearchQuery, setSelectedCluster, handleRarityReset, handleSortChange])

  // A pager press replaces the list: put the reader at its top edge instead of
  // leaving focus on a control that moved or disabled itself. Filters that
  // reset the page never take focus, so only a pager press arms the move.
  const resultsRef = useRef<HTMLDivElement>(null)
  const pendingFocusPage = useRef<number | null>(null)
  const handlePageChange = useCallback(
    (page: number) => {
      const clampedPage =
        totalPages === 0 ? 1 : Math.min(Math.max(1, page), totalPages)
      if (clampedPage === currentPage) return
      pendingFocusPage.current = clampedPage
      setCurrentPage(clampedPage)
    },
    [currentPage, totalPages, setCurrentPage]
  )
  useEffect(() => {
    if (pendingFocusPage.current === null) return
    const targetPage = pendingFocusPage.current
    pendingFocusPage.current = null
    if (targetPage !== currentPage) return
    const results = resultsRef.current
    if (!results) return
    results.focus({ preventScroll: true })
    results.scrollIntoView?.({ block: 'start' })
  }, [currentPage, totalPages, itemsPerPage])

  const showSkeletons = loading && guilds.length === 0
  const hasSourceGuilds = guilds.some(hasPublicStats)
  const selected = useGuildComparison(guilds)
  const maxDamage =
    new Set(filteredGuilds.map((row) => row.season)).size === 1 &&
    filteredGuilds[0]?.season
      ? Math.max(
          0,
          ...filteredGuilds.map((row) =>
            sortBy === 'average' ? row.avg_damage_per_battle : row.total_damage
          )
        )
      : 0
  const handleSizeChange = (size: number) => {
    if (!pageSizes.includes(size) || itemsPerPage === size) return
    const target = pageForSize(currentPage, itemsPerPage, size)
    pendingFocusPage.current = target
    setItemsPerPage(size)
    setCurrentPage(target)
  }
  const formattedLastRefreshed =
    lastRefreshed && hasMounted ? lastRefreshed.toLocaleTimeString() : '—'
  const skeletonGuilds = useMemo(
    () =>
      Array.from(
        { length: SKELETON_CARD_COUNT },
        (_, index) => `guild-skeleton-${index + 1}`
      ),
    []
  )

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageHeader
        title="Explore Guilds"
        kicker="Public raid snapshots"
        description="Open a guild to see its best hits or select up to three to compare."
      />
      <GuildFilterPanel
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCluster={selectedCluster}
        onClusterChange={setSelectedCluster}
        clusters={clusters}
        sortBy={sortBy}
        onSortChange={handleSortChange}
        availableRarities={availableRarities}
        selectedRarities={selectedRarities}
        defaultRarities={defaultRarities}
        quickCount={
          selected.selected.length
            ? 0
            : Math.min(paginatedGuilds.length, maxComparison)
        }
        onCompareFirst={() => selected.compareFirst(paginatedGuilds)}
        onRarityChange={handleRarityChange}
        onRarityReset={handleRarityReset}
        onResetFilters={handleResetFilters}
        lastRefreshed={lastRefreshed}
        error={error}
        hasMounted={hasMounted}
        refreshing={refreshing}
        onRefresh={handleManualRefresh}
        showSkeletons={showSkeletons}
        filteredGuilds={filteredGuilds}
        guilds={guilds}
      />

      {/* Reload Error Banner (when prior displayable guilds remain visible) */}
      {!showSkeletons && error && hasSourceGuilds && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--warning) bg-(--card-bg) p-(--kit-pad) text-sm"
        >
          <div className="space-y-0.5">
            <p className="font-medium text-primary-wh40k">
              Unable to refresh guild snapshots — showing the last loaded
              results.
            </p>
            <p className="text-secondary-wh40k">
              Last successful update: {formattedLastRefreshed}
            </p>
          </div>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="min-h-11 inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-1.5 text-sm font-medium text-primary-wh40k transition-colors hover:bg-(--hover-bg) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {refreshing ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      <CompareGuilds
        state={selected}
        onClear={() => {
          const list = resultsRef.current
          if (!list) return
          list.focus({ preventScroll: true })
          list.scrollIntoView?.({ block: 'start' })
        }}
      />
      <h2 className="sr-only">Public guild results</h2>
      <div
        ref={resultsRef}
        onFocusCapture={(event) => {
          const node = event.target
          if (event.currentTarget === node || !node.matches(':focus-visible'))
            return
          const bounds = node.getBoundingClientRect()
          if (
            bounds.height &&
            bounds.top < (selected.selected.length ? 128 : 68)
          )
            node.scrollIntoView?.({ block: 'center' })
        }}
        role="region"
        aria-label={
          totalPages > 1
            ? `Guilds, page ${currentPage} of ${totalPages}`
            : 'Guilds'
        }
        aria-busy={showSkeletons}
        tabIndex={-1}
        className="grid min-w-0 grid-cols-1 gap-2 scroll-mt-36 [&_button]:scroll-mt-36 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:shadow-[0_0_0_2px_black]"
      >
        {showSkeletons &&
          skeletonGuilds.map((id) => <GuildCardSkeleton key={id} />)}
        {!showSkeletons &&
          paginatedGuilds.map((guild) => (
            <GuildCard
              key={guild.guild_code}
              guild={guild}
              selected={selected.selected.includes(guild)}
              limitReached={selected.selected.length >= maxComparison}
              onCompare={selected.toggle}
              onRefresh={handleManualRefresh}
              maxDamage={maxDamage}
              sortBy={sortBy}
              customRarity={customRarity}
              onRarityReset={handleRarityReset}
              isExpanded={expandedGuild === guild.guild_code}
              onToggleExpand={toggleGuildExpansion}
              selectedRarities={selectedRarities}
              defaultRarities={defaultRarities}
              hasMounted={hasMounted}
            />
          ))}
        {/* Initial Read Failure */}
        {!showSkeletons && error && !hasSourceGuilds && (
          <div role="alert" className="text-center py-12">
            <AlertCircle
              className="w-12 h-12 text-secondary-wh40k mx-auto mb-4"
              aria-hidden="true"
            />
            <p className="font-medium text-primary-wh40k">
              Unable to load public guild snapshots
            </p>
            <p className="text-sm text-secondary-wh40k mt-2">{error}</p>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="min-h-11 mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-4 py-2 text-sm font-medium text-primary-wh40k transition-colors hover:inset-ring-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {refreshing ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        )}
        {/* Empty State (distinguish empty source vs zero filter matches) */}
        {!showSkeletons &&
          !(error && !hasSourceGuilds) &&
          sortedGuilds.length === 0 && (
            <div className="text-center py-12">
              <Trophy
                className="w-12 h-12 text-secondary-wh40k mx-auto mb-4"
                aria-hidden="true"
              />
              {loading ? (
                <p className="text-secondary-wh40k">Loading guild data...</p>
              ) : hasSourceGuilds ? (
                <>
                  <p className="text-secondary-wh40k">
                    No guilds found matching your filters
                  </p>
                  <p className="text-xs text-secondary-wh40k mt-2">
                    Adjust search or cluster filters to see more guilds.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-secondary-wh40k">
                    No guilds found in the public snapshot
                  </p>
                  <p className="text-xs text-secondary-wh40k mt-2">
                    Public guild snapshots are currently empty. Check back after
                    the next scheduled refresh.
                  </p>
                </>
              )}
            </div>
          )}
      </div>

      {showSkeletons && <div className="mt-6 h-12" />}

      {/* Pagination Controls */}
      {!showSkeletons &&
        (sortedGuilds.length > 10 || itemsPerPage !== 20) &&
        totalPages > 0 && (
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            startIndex={startIndex}
            endIndex={endIndex}
            totalItems={sortedGuilds.length}
            itemsPerPage={itemsPerPage}
            onSizeChange={handleSizeChange}
            onPageChange={handlePageChange}
          />
        )}
    </div>
  )
}
