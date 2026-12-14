'use client'

import { useRef } from 'react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { Search } from 'lucide-react'
import type { RecentAttempt } from '../_types'
import { KNOWN_ZONE_TYPES, zoneDisplayName } from '@/app/lib/war/war-naming'

export interface ActivityFilters {
  playerSearch: string
  selectedZone: string
}

export const DEFAULT_FILTERS: ActivityFilters = {
  playerSearch: '',
  selectedZone: 'all'
}

export function applyActivityFilters(
  attempts: RecentAttempt[],
  filters: ActivityFilters
): RecentAttempt[] {
  let result = attempts

  const q = filters.playerSearch.trim().toLowerCase()
  if (q) {
    result = result.filter(
      (a) =>
        a.attacker.name.toLowerCase().includes(q) ||
        a.defender.name.toLowerCase().includes(q) ||
        a.attacker.guildTag.toLowerCase().includes(q) ||
        a.defender.guildTag.toLowerCase().includes(q)
    )
  }

  if (filters.selectedZone !== 'all') {
    // Legacy zone_name is 'trenches' for all three Trenches zones.
    result = result.filter((a) => a.zoneType === filters.selectedZone)
  }

  return result
}

interface ActivityFilterBarProps {
  filters: ActivityFilters
  onChange: (filters: ActivityFilters) => void
  attempts: RecentAttempt[]
  partial?: boolean
}
export default function ActivityFilterBar({
  filters,
  onChange,
  attempts,
  partial
}: ActivityFilterBarProps) {
  const field = useRef<HTMLInputElement>(null)
  const options = new Set(attempts.map((a) => a.zoneType).filter(Boolean))
  if (partial) for (const zone of KNOWN_ZONE_TYPES) options.add(zone)
  if (filters.selectedZone !== 'all') options.add(filters.selectedZone)
  const zones = [...options]
    .map((value) => ({ value, name: zoneDisplayName(value) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en-US'))
  return (
    <FilterBar
      inlineSearch
      activeCount={
        Number(!!filters.playerSearch) + Number(filters.selectedZone !== 'all')
      }
      onReset={() => {
        onChange(DEFAULT_FILTERS)
        field.current?.focus()
      }}
      search={
        <label className="relative min-w-0 flex-1 basis-40">
          <span className="sr-only">Find a player or guild</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
          />
          <input
            ref={field}
            type="search"
            value={filters.playerSearch}
            onChange={(e) =>
              onChange({ ...filters, playerSearch: e.target.value })
            }
            placeholder="Player or guild"
            className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pl-9 pr-2 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
          />
        </label>
      }
      primaryFilters={
        zones.length > 0 && (
          <select
            aria-label="Zone"
            className="min-h-11 min-w-0 max-w-full flex-1 basis-36 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-sm text-primary-wh40k sm:max-w-64 [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
            value={filters.selectedZone}
            onChange={(e) =>
              onChange({ ...filters, selectedZone: e.target.value })
            }
          >
            <option value="all">All zones</option>
            {zones.map(({ value, name }) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        )
      }
    />
  )
}
