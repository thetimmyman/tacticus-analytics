'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { Input, Button } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'

export function useInviteFilters<
  T extends { display_name: string; player_id: string }
>(
  items: T[],
  statusFor: (item: T) => string,
  limit: number,
  kind: 'members' | 'invite history',
  statuses: string[]
) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [expanded, setExpanded] = useState(false)
  const term = query.trim().toLowerCase()
  const exact =
    !!term && items.some((item) => item.player_id.toLowerCase() === term)
  const matches = items.filter(
    (item) =>
      (!status || statusFor(item) === status) &&
      (exact
        ? item.player_id.toLowerCase() === term
        : item.display_name.toLowerCase().includes(term))
  )
  const names = new Map<string, string>()
  const duplicates = matches.some((item) => {
    const name = item.display_name.trim().toLowerCase()
    const previous = names.get(name)
    names.set(name, item.player_id)
    return previous !== undefined && previous !== item.player_id
  })
  const rows = expanded ? matches : matches.slice(0, limit)
  const filters = (
    <>
      <FilterBar
        inlineSearch
        search={
          <div className="relative min-w-0 flex-[3_1_12rem]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <Input
              type="search"
              autoComplete="off"
              aria-label={'Search ' + kind}
              value={query}
              placeholder="Player name or ID"
              onChange={(e) => {
                setQuery(e.target.value)
                setExpanded(false)
              }}
              className="min-h-11 pl-9! text-base placeholder:opacity-100! sm:text-sm"
            />
          </div>
        }
        primaryFilters={
          <select
            aria-label={kind === 'members' ? 'Member status' : 'Invite status'}
            value={status}
            className="min-h-11 min-w-0 flex-[1_1_9rem] rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:text-sm"
            onChange={(e) => {
              setStatus(e.target.value)
              setExpanded(false)
            }}
          >
            <option value="">All statuses</option>
            {statuses.map((state) => (
              <option key={state}>{state}</option>
            ))}
          </select>
        }
        activeCount={Number(!!query) + Number(!!status)}
        onReset={() => {
          setQuery('')
          setStatus('')
          setExpanded(false)
        }}
      />
      {status || term || matches.length > limit || duplicates ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-secondary-wh40k">
          <p className="min-w-0 flex-[1_1_8rem]" role="status">
            {exact && matches.length
              ? 'Exact player ID match'
              : (rows.length === matches.length
                  ? matches.length
                  : rows.length + ' of ' + matches.length) +
                (matches.length === 1 ? ' match' : ' matches')}
            {duplicates && (
              <span className="block">
                Players share the same name. Search by full player ID to confirm
                a match.
              </span>
            )}
          </p>
          {matches.length > limit && (
            <Button
              variant="outline"
              className="min-h-11 gap-2 text-sm"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show fewer' : 'Show all ' + matches.length}
            </Button>
          )}
        </div>
      ) : null}
    </>
  )
  return { filters, rows }
}
