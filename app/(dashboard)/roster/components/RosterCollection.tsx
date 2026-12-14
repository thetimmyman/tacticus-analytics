'use client'

import { useEffect, useMemo, useRef } from 'react'
import { processUnits } from '../_lib/process-units'
import { useHeroMappings } from '../_lib/useHeroMappings'
import { useRosterFilters } from '../_lib/useRosterFilters'
import { useRosterViewState } from '../_lib/useRosterViewState'
import type { RosterUnit } from '../utils/roster-helpers'
import { RosterFilterBar } from './RosterFilterBar'
import { RosterPagination } from './RosterPagination'
import { RosterToolbar } from './RosterToolbar'
import { RosterUnitsView } from './RosterUnitsView'

/** Keep page preferences and filter choices mounted during a refresh. */
export function useRosterCollection(units: RosterUnit[]) {
  const heroMappings = useHeroMappings()
  const rf = useRosterFilters(units, heroMappings)
  const view = useRosterViewState()
  const { setCurrentPage, pageSize } = view
  useEffect(() => {
    setCurrentPage(1)
  }, [
    rf.searchTerm,
    rf.factionFilter,
    rf.allianceFilter,
    rf.rarityFilter,
    rf.rankTierFilter,
    rf.abilityMinFilter,
    rf.abilityMaxFilter,
    rf.metaTeamFilter,
    setCurrentPage
  ])
  const results = useMemo(
    () => processUnits(rf.filteredAndSortedUnits, heroMappings),
    [rf.filteredAndSortedUnits, heroMappings]
  )
  const totalPages = Math.ceil(results.length / pageSize)
  const currentPage = Math.min(view.currentPage, Math.max(1, totalPages))
  return {
    ...view,
    currentPage,
    totalPages,
    results,
    rf,
    totalCount: units.length
  }
}

export function RosterCollection({
  rf,
  results,
  totalCount,
  currentPage,
  totalPages,
  viewMode,
  changeViewMode,
  pageSize,
  setPageSize,
  setCurrentPage
}: ReturnType<typeof useRosterCollection>) {
  const resultStart = useRef<HTMLElement>(null)
  const returnToResults = useRef(false)
  useEffect(() => {
    if (!returnToResults.current) return
    returnToResults.current = false
    resultStart.current?.focus({ preventScroll: true })
    resultStart.current?.scrollIntoView({ block: 'start' })
  }, [currentPage, pageSize])
  const start = (currentPage - 1) * pageSize
  return (
    <div className="kit-stack">
      <RosterFilterBar rf={rf} />
      <section
        aria-label="Roster results"
        tabIndex={-1}
        ref={resultStart}
        className="min-w-0 scroll-mt-16 lg:scroll-mt-24 rounded-xl outline-hidden"
      >
        <RosterToolbar
          rf={rf}
          shownCount={results.length}
          totalCount={totalCount}
          viewMode={viewMode}
          onViewModeChange={changeViewMode}
        />
        <RosterUnitsView
          units={results.slice(start, start + pageSize)}
          detailUnits={results}
          totalFilteredCount={results.length}
          totalCount={totalCount}
          viewMode={viewMode}
          rf={rf}
        />
      </section>
      {results.length > 0 && (
        <RosterPagination
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={results.length}
          onPageChange={(page) => {
            returnToResults.current = true
            setCurrentPage(page)
          }}
          onPageSizeChange={(size) => {
            returnToResults.current = true
            setPageSize(size)
            setCurrentPage(1)
          }}
        />
      )}
    </div>
  )
}
