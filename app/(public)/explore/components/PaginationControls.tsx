'use client'
import { pageSizes } from '../explore-model'
interface PaginationControlsProps {
  currentPage: number
  totalPages: number
  startIndex: number
  endIndex: number
  totalItems: number
  itemsPerPage: number
  onSizeChange: (size: number) => void
  onPageChange: (page: number) => void
}

export function PaginationControls({
  currentPage,
  totalPages,
  startIndex,
  endIndex,
  totalItems,
  itemsPerPage,
  onPageChange,
  onSizeChange
}: PaginationControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 py-3 sm:justify-between">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-sm text-secondary-wh40k tabular-nums">
          Showing {startIndex + 1}-{Math.min(endIndex, totalItems)} of{' '}
          {totalItems} guilds
        </span>
        <select
          aria-label="Guilds per page"
          value={itemsPerPage}
          onChange={(e) => onSizeChange(Number(e.target.value))}
          className="min-h-11 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm text-primary-wh40k"
        >
          {pageSizes.map((n) => (
            <option key={n} value={n}>
              {n} per page
            </option>
          ))}
        </select>
      </div>
      {totalPages > 1 && (
        <nav aria-label="Guild list pages" className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous page"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className={`min-h-11 px-2 py-1 rounded border ${
              currentPage === 1
                ? 'border-(--card-border) text-secondary-wh40k cursor-not-allowed'
                : 'border-(--card-border) text-primary-wh40k hover:inset-ring-2'
            }`}
          >
            Previous
          </button>

          {/* The numbered row is up to eleven items wide; it needs a desktop width. */}
          <span className="xl:hidden px-1 text-sm text-secondary-wh40k whitespace-nowrap">
            Page {currentPage} of {totalPages}
          </span>

          <div className="hidden xl:flex items-center gap-1">
            {/* Show first page */}
            {currentPage > 3 && (
              <>
                <button
                  type="button"
                  aria-label="Page 1"
                  onClick={() => onPageChange(1)}
                  className="min-h-11 min-w-11 px-2 py-1 rounded-sm border border-(--card-border) text-primary-wh40k hover:inset-ring-2"
                >
                  1
                </button>
                {currentPage > 4 && (
                  <span aria-hidden="true" className="text-secondary-wh40k">
                    ...
                  </span>
                )}
              </>
            )}

            {/* Show pages around current */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((page) => {
                const distance = Math.abs(page - currentPage)
                return distance <= 2
              })
              .map((page) => (
                <button
                  type="button"
                  key={`page-${page}`}
                  aria-label={`Page ${page}`}
                  aria-current={page === currentPage ? 'page' : undefined}
                  onClick={() => onPageChange(page)}
                  className={`min-h-11 min-w-11 px-2 py-1 rounded border ${
                    page === currentPage
                      ? 'border-primary-wh40k bg-primary-wh40k text-on-primary-wh40k'
                      : 'border-(--card-border) text-primary-wh40k hover:inset-ring-2'
                  }`}
                >
                  {page}
                </button>
              ))}

            {/* Show last page */}
            {currentPage < totalPages - 2 && (
              <>
                {currentPage < totalPages - 3 && (
                  <span aria-hidden="true" className="text-secondary-wh40k">
                    ...
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Page ${totalPages}`}
                  onClick={() => onPageChange(totalPages)}
                  className="min-h-11 min-w-11 px-2 py-1 rounded-sm border border-(--card-border) text-primary-wh40k hover:inset-ring-2"
                >
                  {totalPages}
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Next page"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className={`min-h-11 px-2 py-1 rounded border ${
              currentPage === totalPages
                ? 'border-(--card-border) text-secondary-wh40k cursor-not-allowed'
                : 'border-(--card-border) text-primary-wh40k hover:inset-ring-2'
            }`}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  )
}
