'use client'

import { ArrowUp, ArrowDown } from 'lucide-react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import {
  SORT_OPTIONS,
  type RosterViewMode,
  type SortField
} from '../_lib/roster-constants'
import type { RosterFiltersApi } from '../_lib/useRosterFilters'
import { RosterSelect } from './RosterFilterBar'

interface RosterToolbarProps {
  rf: RosterFiltersApi
  shownCount: number
  totalCount: number
  viewMode: RosterViewMode
  onViewModeChange: (mode: RosterViewMode) => void
}

export function RosterToolbar({
  rf,
  shownCount,
  totalCount,
  viewMode,
  onViewModeChange
}: RosterToolbarProps) {
  const ascending = rf.sortDirection === 'asc'
  const Order = ascending ? ArrowUp : ArrowDown
  return (
    <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
      <span
        className="min-w-0 text-sm tabular-nums text-secondary-wh40k"
        aria-live="polite"
        aria-atomic="true"
      >
        <strong className="text-primary-wh40k">{shownCount}</strong>
        {shownCount !== totalCount ? ` of ${totalCount}` : ''}{' '}
        {totalCount === 1 ? 'character' : 'characters'}
      </span>
      <SegmentedToggle
        label="Roster view"
        value={viewMode}
        onChange={onViewModeChange}
        options={[
          { value: 'grid', label: 'Portraits' },
          { value: 'table', label: 'Details' }
        ]}
        className="ml-auto [&>button]:min-h-11 [&>button]:text-sm"
      />
      {viewMode === 'grid' && (
        <div className="flex min-w-0 basis-full items-center gap-2 sm:basis-auto">
          <span className="shrink-0 text-sm text-secondary-wh40k">Sort by</span>
          <RosterSelect
            value={rf.sortField}
            onChange={(value) => rf.changeSortField(value as SortField)}
            ariaLabel="Sort by"
            className="flex-1 sm:w-36 sm:flex-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </RosterSelect>
          <button
            type="button"
            onClick={rf.toggleSortDirection}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
            aria-label={
              ascending
                ? 'Ascending. Sort descending'
                : 'Descending. Sort ascending'
            }
          >
            <Order className="size-4" aria-hidden="true" />
            {ascending ? 'Ascending' : 'Descending'}
          </button>
        </div>
      )}
    </div>
  )
}
