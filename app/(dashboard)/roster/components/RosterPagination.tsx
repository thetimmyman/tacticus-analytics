'use client'

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  type LucideIcon
} from 'lucide-react'

interface RosterPaginationProps {
  currentPage: number
  totalPages: number
  pageSize: number
  totalItems: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

export function RosterPagination({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange
}: RosterPaginationProps) {
  const step = (label: string, Icon: LucideIcon, target: number) => (
    <button
      type="button"
      onClick={() => onPageChange(target)}
      disabled={target < 1 || target > totalPages || target === currentPage}
      className="grid size-11 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-40"
      aria-label={label}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  )
  return (
    <nav
      aria-label="Roster pages"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-3 text-sm tabular-nums text-secondary-wh40k"
    >
      <div className="flex flex-1 basis-full items-center justify-between gap-2 sm:basis-auto sm:justify-start sm:gap-4">
        <span aria-live="polite" aria-atomic="true">
          {(currentPage - 1) * pageSize + 1}–
          {Math.min(currentPage * pageSize, totalItems)} of {totalItems}
        </span>
        <label className="flex items-center gap-2">
          Per page
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-11 appearance-none rounded-lg border border-(--card-border) bg-(--input-bg) py-1 pl-2 text-base text-(--input-text) sm:text-sm"
          >
            {[30, 60, 120, 240].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      {totalPages > 1 && (
        <div className="flex w-full items-center justify-center gap-1 sm:w-auto">
          {step('First page', ChevronsLeft, 1)}
          {step('Previous page', ChevronLeft, currentPage - 1)}
          <span className="px-2 text-primary-wh40k">
            {currentPage} / {totalPages}
          </span>
          {step('Next page', ChevronRight, currentPage + 1)}
          {step('Last page', ChevronsRight, totalPages)}
        </div>
      )}
    </nav>
  )
}
