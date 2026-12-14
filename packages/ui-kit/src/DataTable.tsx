'use client'

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import {
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'
import clsx from 'clsx'
import { EmptyState } from './EmptyState'

export type SortDirection = 'asc' | 'desc'

export interface DataTableColumn<Row, Key extends string = string> {
  /** Stable identifier, also used as the sort key. */
  key: Key
  header: ReactNode
  /** Short text equivalent for a rich header in sort controls. */
  sortLabel?: string
  render: (row: Row) => ReactNode
  /** Identify the metric or record that labels the rest of the row. */
  rowHeader?: boolean
  /** Defaults to true. */
  sortable?: boolean
  /** Defaults to the rendered string. */
  sortValue?: (row: Row) => number | string
  className?: string
  headerClassName?: string
  /** Native `title` for the `<th>` (kept off `header` so the sort label stays a string). */
  headerTitle?: string
  align?: 'left' | 'center' | 'right'
}

type DataTableSortState<Key extends string> = {
  key: Key
  direction: SortDirection
}

type DataTableSortChange<Key extends string> = (
  sort: DataTableSortState<Key>
) => void

interface DataTableBaseProps<Row, Key extends string> {
  rows: Row[]
  columns: DataTableColumn<Row, Key>[]
  rowKey: (row: Row) => string
  /** Pointer convenience only; keyboard users need a real button or link in a column. */
  onRowClick?: (row: Row) => void
  /**
   * Per-row classes on the row chrome. A plain `bg-*` loses to the hover rule's specificity,
   * so tints that must survive hover need `!bg-*`.
   */
  rowClassName?: (row: Row) => string | undefined
  empty?: ReactNode
  /**
   * Cards replace the table below the chosen breakpoint. Numeric comparison matrices stay tables.
   * Both views use the same resolved rows and sort state.
   * 'auto' uses the first column as title and the remaining label/value pairs.
   * Automatic cards require a column; a custom renderer owns its content and
   * may use no table columns.
   */
  mobileCard?: 'auto' | ((row: Row) => ReactNode)
  /** Wider reports can keep the card view when the desktop sidebar first appears. */
  tableFrom?: 'lg' | 'xl'
  className?: string
  tableClassName?: string
  /** Accessible name for the native table, including compact comparisons. */
  'aria-label'?: string
  density?: 'default' | 'compact'
  /**
   * Keeps the header row in view while the body scrolls. The table then scrolls
   * inside `maxHeight`, so a page that scrolls the whole document sees no change.
   */
  stickyHeader?: boolean
  /** Keep row identities visible during horizontal scrolling, including above the mobile-card breakpoint. */
  stickyFirstColumn?: boolean
  /** Height at which a sticky-header table starts to scroll. Default `70vh`. */
  maxHeight?: string
}

interface DataTableUncontrolledSortProps<Key extends string> {
  defaultSort?: DataTableSortState<Key>
  sort?: never
  /** Observer only; the table still owns and applies the resolved sort. */
  onSortChange?: DataTableSortChange<Key>
  externallySorted?: never
}

interface DataTableControlledSortProps<Key extends string> {
  defaultSort?: never
  /** Controlled mode requires a change handler so sortable headers are never no-ops. */
  sort: DataTableSortState<Key>
  onSortChange: DataTableSortChange<Key>
  /** `rows` already arrive in the caller's order; render them without re-sorting. */
  externallySorted?: boolean
}

export type DataTableProps<
  Row,
  Key extends string = string
> = DataTableBaseProps<Row, Key> &
  (DataTableUncontrolledSortProps<Key> | DataTableControlledSortProps<Key>)

const alignClass = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right'
} as const

const justifyClass = {
  left: 'justify-start',
  center: 'justify-center',
  right: 'justify-end'
} as const

export function DataTable<Row, Key extends string = string>({
  rows,
  columns,
  defaultSort,
  sort,
  onSortChange,
  externallySorted,
  rowKey,
  onRowClick,
  rowClassName,
  empty,
  mobileCard,
  tableFrom = 'lg',
  className,
  tableClassName,
  'aria-label': tableLabel,
  density = 'default',
  stickyHeader = false,
  stickyFirstColumn = !mobileCard && columns.length >= 5,
  maxHeight = '70vh'
}: DataTableProps<Row, Key>) {
  // Edge shadows show that more of a wide table lies beyond the visible edge.
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({
    start: false,
    end: false,
    vertical: false
  })
  const updateEdges = useCallback(() => {
    const node = scrollerRef.current
    if (!node) return
    const start = node.scrollLeft > 1
    const end = node.scrollLeft + node.clientWidth < node.scrollWidth - 1
    const vertical = node.scrollHeight > node.clientHeight + 1
    setEdges((prev) =>
      prev.start === start && prev.end === end && prev.vertical === vertical
        ? prev
        : { start, end, vertical }
    )
  }, [])
  useEffect(() => {
    const node = scrollerRef.current
    if (!node) return
    updateEdges()
    node.addEventListener('scroll', updateEdges, { passive: true })
    if (typeof ResizeObserver === 'undefined') {
      return () => node.removeEventListener('scroll', updateEdges)
    }
    const observer = new ResizeObserver(updateEdges)
    observer.observe(node)
    const table = node.querySelector('table')
    if (table) observer.observe(table)
    return () => {
      node.removeEventListener('scroll', updateEdges)
      observer.disconnect()
    }
  }, [updateEdges])

  const [internalSortKey, setInternalSortKey] = useState<Key | undefined>(
    defaultSort?.key
  )
  const [internalDirection, setInternalDirection] = useState<SortDirection>(
    defaultSort?.direction ?? 'desc'
  )

  const mobileSortId = useId()
  const scrollId = useId()

  const isControlled = sort !== undefined
  const requestedSortKey = isControlled ? sort.key : internalSortKey
  const requestedDirection = isControlled ? sort.direction : internalDirection
  // A removed active sort column (e.g. a preset switch) recovers to defaultSort, not unsorted.
  const hasColumn = (key: Key | undefined) =>
    key !== undefined && columns.some((c) => c.key === key)
  const sortKey = hasColumn(requestedSortKey)
    ? requestedSortKey
    : !isControlled && hasColumn(defaultSort?.key)
      ? defaultSort?.key
      : undefined
  const direction =
    sortKey === requestedSortKey
      ? requestedDirection
      : (defaultSort?.direction ?? 'desc')

  // Persist the fallback, or switching the old column back resurrects stale sort
  // state and the first click on the fallback becomes a no-op.
  useEffect(() => {
    if (isControlled || sortKey === requestedSortKey) return
    setInternalSortKey(sortKey)
    setInternalDirection(direction)
  }, [direction, isControlled, requestedSortKey, sortKey])

  const sortConfigError =
    isControlled && !onSortChange
      ? 'DataTable: `sort` requires `onSortChange`; controlled headers must not be no-op controls.'
      : isControlled && defaultSort
        ? 'DataTable: `sort` and `defaultSort` are mutually exclusive.'
        : !isControlled && externallySorted !== undefined
          ? 'DataTable: `externallySorted` requires controlled `sort` and `onSortChange` props.'
          : null
  // Re-sorting an upstream-paginated slice would silently reorder it.
  const skipInternalSort = Boolean(isControlled && externallySorted)

  const sorted = useMemo(() => {
    if (skipInternalSort) return rows
    if (!sortKey) return rows
    const column = columns.find((c) => c.key === sortKey)
    if (!column) return rows
    const accessor =
      column.sortValue ?? ((row: Row) => String(column.render(row) ?? ''))
    return [...rows].sort((a, b) => {
      const aVal = accessor(a)
      const bVal = accessor(b)
      // Fixed en-US collation keeps SSR and browser hydration row order aligned across locales.
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        const comparison = aVal.localeCompare(bVal, 'en-US')
        return direction === 'asc' ? comparison : -comparison
      }
      if (aVal < bVal) return direction === 'asc' ? -1 : 1
      if (aVal > bVal) return direction === 'asc' ? 1 : -1
      return 0
    })
  }, [rows, columns, sortKey, direction, skipInternalSort])

  if (sortConfigError) {
    throw new Error(sortConfigError)
  }

  const onSort = (key: Key, sortable: boolean | undefined) => {
    if (sortable === false) return
    const nextDirection: SortDirection =
      sortKey === key ? (direction === 'asc' ? 'desc' : 'asc') : 'desc'
    if (!isControlled) {
      setInternalSortKey(key)
      setInternalDirection(nextDirection)
    }
    onSortChange?.({ key, direction: nextDirection })
  }

  const columnLabel = (column: DataTableColumn<Row, Key>) =>
    column.sortLabel ||
    (typeof column.header === 'string' && column.header) ||
    column.headerTitle ||
    String(column.key)

  const getSortLabel = (
    column: DataTableColumn<Row, Key>,
    isActive: boolean,
    isSortable: boolean
  ) => {
    const headerText = columnLabel(column)
    if (!isSortable) return undefined
    if (!isActive) return `Sort by ${headerText}`
    return direction === 'asc'
      ? `Sort ${headerText} descending`
      : `Sort ${headerText} ascending`
  }

  // Builds a card from column metadata: first column is the title, the rest are
  // label/value pairs. Callers that need a different row shape pass a function.
  const autoCard = (row: Row) => {
    const [title, ...rest] = columns
    if (!title) {
      throw new Error(
        'DataTable: automatic mobile cards require at least one column.'
      )
    }
    // Unlabeled cells may contain actions, so retain them outside the field list.
    const fields = rest.filter((col) => col.header !== '')
    const actions = rest.filter((col) => col.header === '')
    return (
      <>
        <div className="text-sm font-semibold wrap-anywhere text-primary-wh40k">
          {title.render(row)}
        </div>
        {fields.length > 0 && (
          <dl className="mt-2 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 border-t border-(--card-border) pt-2 text-sm tabular-nums">
            {fields.map((col) => (
              <Fragment key={col.key}>
                <dt
                  className="min-w-0 wrap-anywhere text-secondary-wh40k"
                  title={col.headerTitle}
                >
                  {col.header}
                </dt>
                <dd
                  className={clsx(
                    'min-w-0 wrap-anywhere font-medium text-primary-wh40k',
                    col.align !== 'left' && 'text-right'
                  )}
                >
                  {col.render(row)}
                </dd>
              </Fragment>
            ))}
          </dl>
        )}
        {actions.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-(--card-border) pt-2">
            {actions.map((col) => (
              <Fragment key={col.key}>{col.render(row)}</Fragment>
            ))}
          </div>
        )}
      </>
    )
  }

  let mobileList: ReactNode = null
  if (mobileCard) {
    const renderCard = typeof mobileCard === 'function' ? mobileCard : autoCard
    mobileList =
      sorted.length === 0 ? (
        (empty ?? <EmptyState size="md" title="No data available." />)
      ) : (
        <ul className="space-y-2">
          {sorted.map((row) => (
            <li
              key={rowKey(row)}
              className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-3 text-primary-wh40k focus-within:border-(--primary)"
            >
              {renderCard(row)}
            </li>
          ))}
        </ul>
      )
  }

  const sortableColumns = columns.filter((col) => col.sortable !== false)

  const activeColumn = sortableColumns.find((column) => column.key === sortKey)
  const overflowing = edges.start || edges.end
  const scrollable = overflowing || edges.vertical
  const scrollColumns = (sign: -1 | 1) => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const headers = Array.from(scroller.querySelectorAll('thead > tr > th'))
      .map((header) => header.getBoundingClientRect())
      .filter((rect) => rect.width > 0)
    const pinned = stickyFirstColumn ? (headers.shift()?.width ?? 0) : 0
    const start = scroller.getBoundingClientRect().left + pinned
    const available = Math.max(1, scroller.clientWidth - pinned)
    // Retain at least one touch target of context. If an entire cell is
    // wider than what remains, advance one viewport instead.
    const stops = headers
      .map((header) => header.left - start)
      .filter((offset) => sign * offset > 1 && sign * offset <= available - 44)
    const left = sign === 1 ? stops.at(-1) : stops[0]
    scroller.scrollBy({
      left: left == null ? sign * available : Math.ceil(left) + 1
    })
  }
  const edgeShadow = (side: 'start' | 'end') =>
    clsx(
      'pointer-events-none absolute inset-y-0 z-20 w-3 transition-opacity duration-fast',
      side === 'start'
        ? 'left-0 bg-linear-to-r from-[color-mix(in_srgb,var(--text-primary)_24%,transparent)] to-transparent'
        : 'right-0 bg-linear-to-l from-[color-mix(in_srgb,var(--text-primary)_24%,transparent)] to-transparent',
      edges[side] ? 'opacity-100' : 'opacity-0'
    )

  return (
    <div className={clsx('min-w-0', className)}>
      {sortableColumns.length > 0 && (
        <span role="status" aria-atomic="true" className="sr-only">
          {activeColumn
            ? `Sorted by ${columnLabel(activeColumn)}, ${direction === 'asc' ? 'ascending' : 'descending'}`
            : ''}
        </span>
      )}
      {overflowing && (
        <div
          className={clsx(
            'flex items-center justify-between gap-2 border-b border-(--card-border) bg-(--surface-well) px-3 text-sm text-secondary-wh40k',
            mobileCard &&
              (tableFrom === 'xl' ? 'hidden xl:flex' : 'hidden lg:flex')
          )}
          data-testid="datatable-scroll-hint"
        >
          <span className="min-w-0 font-mono text-micro font-semibold uppercase tracking-[0.08em]">
            Scroll columns
          </span>
          <div role="group" aria-label="Scroll columns" className="flex gap-1">
            <button
              type="button"
              disabled={!edges.start}
              aria-controls={scrollId}
              aria-label="Previous columns"
              className="grid size-11 place-items-center rounded-lg text-primary-wh40k enabled:hover:bg-(--hover-bg) focus-visible:-outline-offset-2 disabled:opacity-40"
              onClick={() => scrollColumns(-1)}
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!edges.end}
              aria-controls={scrollId}
              aria-label="Next columns"
              className="grid size-11 place-items-center rounded-lg text-primary-wh40k enabled:hover:bg-(--hover-bg) focus-visible:-outline-offset-2 disabled:opacity-40"
              onClick={() => scrollColumns(1)}
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      {mobileCard && sortableColumns.length > 0 && (
        <div
          className={clsx(
            '@container/sorting mb-2 flex min-w-0 flex-wrap items-center gap-2',
            tableFrom === 'xl' ? 'xl:hidden' : 'lg:hidden'
          )}
          data-testid="datatable-mobile-sort"
        >
          <label
            className="sr-only shrink-0 text-sm font-medium text-secondary-wh40k @[18rem]/sorting:not-sr-only"
            htmlFor={mobileSortId}
          >
            Sort by
          </label>
          <div className="relative min-w-0 flex-1 basis-24">
            <select
              id={mobileSortId}
              className="h-11 w-full min-w-0 appearance-none rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base sm:text-sm font-medium text-(--input-text)"
              value={activeColumn ? String(activeColumn.key) : ''}
              onChange={(event) => {
                const column = sortableColumns.find(
                  (col) => String(col.key) === event.target.value
                )
                if (column) onSort(column.key, column.sortable)
              }}
            >
              <option value="" disabled>
                Choose
              </option>
              {sortableColumns.map((column) => (
                <option key={column.key} value={String(column.key)}>
                  {columnLabel(column)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-medium text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-60"
            onClick={() => activeColumn && onSort(activeColumn.key, true)}
            disabled={!activeColumn}
            aria-label={
              activeColumn
                ? direction === 'asc'
                  ? 'Ascending. Sort descending'
                  : 'Descending. Sort ascending'
                : 'Order'
            }
          >
            {!activeColumn ? (
              <>
                <ArrowUpDown className="size-4" aria-hidden="true" />
                <span className="sr-only @[25rem]/sorting:not-sr-only">
                  Order
                </span>
              </>
            ) : direction === 'asc' ? (
              <>
                <ArrowUp className="size-4" aria-hidden="true" />
                <span className="sr-only @[25rem]/sorting:not-sr-only">
                  Ascending
                </span>
              </>
            ) : (
              <>
                <ArrowDown className="size-4" aria-hidden="true" />
                <span className="sr-only @[25rem]/sorting:not-sr-only">
                  Descending
                </span>
              </>
            )}
          </button>
        </div>
      )}
      <div className="relative">
        <div
          ref={scrollerRef}
          id={overflowing ? scrollId : undefined}
          className={clsx(
            'overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary)',
            stickyHeader && 'overflow-y-auto'
          )}
          style={stickyHeader ? { maxHeight } : undefined}
          onFocus={(event) => {
            if (!stickyFirstColumn || !overflowing) return
            const cell = event.target.closest('td, th')
            const first = event.currentTarget.querySelector('th')
            if (
              !cell ||
              !first ||
              cell === cell.parentElement?.firstElementChild
            )
              return
            // The browser knows the scroll container, but not the fixed column
            // covering its leading edge. Reveal keyboard focus behind it.
            const frame = event.currentTarget
            const focus = event.target.getBoundingClientRect()
            const left = first.getBoundingClientRect().right
            const right = frame.getBoundingClientRect().left + frame.clientWidth
            if (focus.left < left)
              frame.scrollBy({
                left: Math.floor(focus.left - left),
                behavior: 'instant'
              })
            else if (focus.right > right && focus.width <= right - left)
              frame.scrollBy({
                left: Math.ceil(focus.right - right),
                behavior: 'instant'
              })
          }}
          role={scrollable ? 'region' : undefined}
          aria-label={scrollable ? 'Scrollable data table' : undefined}
          tabIndex={scrollable ? 0 : undefined}
        >
          {mobileCard && (
            <div
              className={clsx(
                '[&_button]:min-h-11 [&_button]:min-w-11',
                tableFrom === 'xl' ? 'xl:hidden' : 'lg:hidden'
              )}
              data-testid="datatable-mobile-cards"
            >
              {mobileList}
            </div>
          )}
          <table
            aria-label={tableLabel}
            className={clsx(
              'w-full text-sm tabular-nums',
              mobileCard &&
                (tableFrom === 'xl' ? 'hidden xl:table' : 'hidden lg:table'),
              tableClassName
            )}
          >
            <thead className="border-b border-(--card-border) bg-(--surface-well)">
              <tr>
                {columns.map((col, colIndex) => {
                  const isActive = sortKey === col.key
                  const isSortable = col.sortable !== false
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={clsx(
                        'border-b border-(--card-border) p-0 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-secondary-wh40k select-none',
                        alignClass[col.align ?? 'left'],
                        stickyFirstColumn &&
                          colIndex === 0 &&
                          'sticky left-0 z-10 max-w-[min(15rem,42vw)] wrap-break-word bg-(--dropdown-bg-solid) shadow-[inset_-1px_-1px_0_var(--card-border)]',
                        // Opaque, so rows scroll beneath it; the first column's corner stays above both.
                        stickyHeader &&
                          'sticky top-0 bg-(--dropdown-bg-solid) shadow-[0_1px_0_var(--card-border)]',
                        stickyHeader && (colIndex === 0 ? 'z-20' : 'z-10'),
                        col.headerClassName,
                        col.className
                      )}
                      title={col.headerTitle}
                      aria-sort={
                        // WAI-ARIA permits aria-sort only on the currently sorted header.
                        !isSortable || !isActive
                          ? undefined
                          : direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                      }
                    >
                      {isSortable ? (
                        <button
                          type="button"
                          className={clsx(
                            'inline-flex min-h-11 w-full items-center gap-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary)',
                            density === 'compact'
                              ? 'px-1 py-1 sm:px-2'
                              : 'px-3 py-2',
                            isActive
                              ? 'font-bold text-primary-wh40k shadow-[inset_0_-2px_0_var(--primary)]'
                              : 'text-secondary-wh40k hover:text-primary-wh40k',
                            justifyClass[col.align ?? 'left']
                          )}
                          onClick={() => onSort(col.key, col.sortable)}
                          aria-label={getSortLabel(col, isActive, isSortable)}
                        >
                          {col.header}
                          {isActive ? (
                            direction === 'asc' ? (
                              <ArrowUp
                                className="size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowDown
                                className="size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            )
                          ) : (
                            <ArrowUpDown
                              className="size-3.5 shrink-0 opacity-60"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      ) : (
                        <span
                          className={clsx(
                            'inline-flex w-full items-center gap-1 font-mono text-micro font-semibold uppercase tracking-[0.06em]',
                            density === 'compact'
                              ? 'px-1 py-1.5 sm:px-2'
                              : 'min-h-11 px-3 py-2',
                            justifyClass[col.align ?? 'left']
                          )}
                        >
                          {col.header}
                        </span>
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="p-0">
                    {empty ?? (
                      <EmptyState size="md" title="No data available." />
                    )}
                  </td>
                </tr>
              ) : (
                sorted.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className={clsx(
                      'border-b border-(--card-border) transition-colors hover:bg-(--hover-bg) focus-within:bg-(--hover-bg) last:border-b-0',
                      onRowClick && 'cursor-pointer',
                      rowClassName?.(row)
                    )}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {columns.map((col, colIndex) => {
                      const Cell = col.rowHeader ? 'th' : 'td'
                      return (
                        <Cell
                          scope={col.rowHeader ? 'row' : undefined}
                          key={col.key}
                          className={clsx(
                            density === 'compact'
                              ? 'px-2 py-1.5 text-secondary-wh40k'
                              : 'px-3 py-2.5 text-secondary-wh40k',
                            col.align === 'right' &&
                              col.key === sortKey &&
                              'font-medium text-primary-wh40k',
                            alignClass[col.align ?? 'left'],
                            stickyFirstColumn &&
                              colIndex === 0 &&
                              'sticky left-0 max-w-[min(15rem,42vw)] wrap-break-word bg-(--dropdown-bg-solid) shadow-[inset_-1px_-1px_0_var(--card-border)]',
                            col.className
                          )}
                        >
                          {stickyFirstColumn && colIndex === 0 ? (
                            <div className="w-max max-w-[min(100%,13rem,32vw)] wrap-anywhere">
                              {col.render(row)}
                            </div>
                          ) : (
                            col.render(row)
                          )}
                        </Cell>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <span
          aria-hidden="true"
          data-testid="datatable-edge-start"
          className={edgeShadow('start')}
        />
        <span
          aria-hidden="true"
          data-testid="datatable-edge-end"
          className={edgeShadow('end')}
        />
      </div>
    </div>
  )
}
