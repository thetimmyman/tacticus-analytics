'use client'

import type { Dispatch, SetStateAction } from 'react'

interface OverallLeaderboardPaginationProps {
  currentPage: number
  totalPages: number
  setCurrentPage: Dispatch<SetStateAction<number>>
}

function desktopPageNumbers(currentPage: number, totalPages: number): number[] {
  return Array.from({ length: Math.min(5, totalPages) }, (_, index) => {
    if (totalPages <= 5 || currentPage <= 3) return index + 1
    if (currentPage >= totalPages - 2) return totalPages - 4 + index
    return currentPage - 2 + index
  })
}

export function OverallLeaderboardPagination({
  currentPage,
  totalPages,
  setCurrentPage
}: OverallLeaderboardPaginationProps) {
  if (totalPages <= 1) return null

  const base =
    'inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm text-primary-wh40k enabled:hover:inset-ring-1 disabled:opacity-50'
  return (
    <nav
      aria-label="Standings pages"
      className="flex flex-wrap items-center justify-center gap-1.5"
    >
      <button
        type="button"
        className={base}
        onClick={() => setCurrentPage(1)}
        disabled={currentPage === 1}
      >
        First
      </button>
      <button
        type="button"
        className={base}
        onClick={() => setCurrentPage(currentPage - 1)}
        disabled={currentPage <= 1}
      >
        Previous
      </button>
      <div className="hidden items-center gap-1.5 sm:flex">
        {desktopPageNumbers(currentPage, totalPages).map((n) => (
          <button
            key={n}
            type="button"
            aria-current={currentPage === n ? 'page' : undefined}
            className={
              currentPage === n
                ? 'inline-flex size-11 items-center justify-center rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-sm font-semibold text-on-cta-wh40k hover:filter-none'
                : base
            }
            onClick={() => setCurrentPage(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={base}
        onClick={() => setCurrentPage(currentPage + 1)}
        disabled={currentPage >= totalPages}
      >
        Next
      </button>
      <button
        type="button"
        className={base}
        onClick={() => setCurrentPage(totalPages)}
        disabled={currentPage === totalPages}
      >
        Last
      </button>
      <span
        className="basis-full text-center text-xs text-secondary-wh40k"
        role="status"
      >
        Page {currentPage} of {totalPages}
      </span>
    </nav>
  )
}
