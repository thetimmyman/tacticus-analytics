'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'

export function useMetricSearch<Row>(
  rows: Row[],
  name: (row: Row) => string | null
) {
  const [query, search] = useState('')
  const { labelFor } = useMemberLabels()
  const needle = query.trim().toLowerCase()
  const found = needle
    ? rows.filter((row) => labelFor(name(row)).toLowerCase().includes(needle))
    : rows
  return { query, search, found, labelFor }
}
export function MetricSearch({
  query,
  search,
  shown,
  total,
  children,
  reset
}: {
  query: string
  search: (q: string) => void
  shown: number
  total: number
  children?: ReactNode
  reset?: () => void
}) {
  const field = useRef<HTMLInputElement>(null)
  return (
    <div className="space-y-2">
      <FilterBar
        inlineSearch
        search={
          <label className="relative min-w-0 flex-1 basis-44">
            <span className="sr-only">Find a player</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              type="search"
              ref={field}
              placeholder="Find a player"
              value={query}
              onChange={(e) => search(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-9 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
            />
          </label>
        }
        primaryFilters={children}
        onReset={() => {
          search('')
          reset?.()
          field.current?.focus()
        }}
        activeCount={Number(!!query) + Number(!!reset)}
      />
      <p
        role="status"
        aria-atomic="true"
        className="text-xs text-secondary-wh40k"
      >
        {shown === 0 && total ? 'No matches. ' : ''}
        {shown === total ? '' : shown + ' of '}
        {total} {total === 1 ? 'player' : 'players'}
      </p>
    </div>
  )
}
export const selectStyle =
  'min-h-11 max-w-full min-w-0 flex-1 basis-40 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-sm text-primary-wh40k sm:max-w-56 [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
