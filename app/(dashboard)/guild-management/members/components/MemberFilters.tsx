'use client'

import { Search } from 'lucide-react'
import { Input } from '@tacticus/ui-kit'
import type { PlayerRole } from '@tacticus/app-core/types'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { getRoleDisplayName } from '@/app/lib/auth/permissions'
import type { RoleFilter } from './types'
import type { ProfileScope } from './directory'

interface MemberFiltersProps {
  searchTerm: string
  onSearchChange: (value: string) => void
  roleFilter: RoleFilter
  onRoleFilterChange: (value: RoleFilter) => void
  roleOptions: PlayerRole[]
  roleBreakdown: Map<PlayerRole, number>
  rosterCount: number
  scope: ProfileScope
  onScopeChange: (value: ProfileScope) => void
  unclaimed: number
  unassigned: number
}

export function MemberFilters({
  searchTerm,
  onSearchChange,
  roleFilter,
  onRoleFilterChange,
  roleOptions,
  roleBreakdown,
  rosterCount,
  scope,
  onScopeChange,
  unclaimed,
  unassigned
}: MemberFiltersProps) {
  const groups = [
    { value: 'all', label: 'Everyone', count: rosterCount },
    { value: 'unclaimed', label: 'Unclaimed', count: unclaimed },
    { value: 'unassigned', label: 'Unassigned', count: unassigned }
  ] as const
  return (
    <FilterBar
      inlineSearch
      search={
        <div className="flex min-w-0 flex-auto basis-64 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
              aria-hidden="true"
            />
            <Input
              aria-label="Search Members"
              type="search"
              className="min-h-11 w-full pl-9 text-base sm:text-sm"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Find a player"
            />
          </div>
          <select
            aria-label="Role Filter"
            value={roleFilter}
            onChange={(e) => onRoleFilterChange(e.target.value as RoleFilter)}
            className="min-h-11 w-28 rounded-lg border border-(--card-border) bg-(--card-bg) pl-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center] sm:w-36"
          >
            <option value="all">All roles</option>
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {getRoleDisplayName(role)} ({roleBreakdown.get(role) ?? 0})
              </option>
            ))}
          </select>
        </div>
      }
      primaryFilters={
        <div
          role="group"
          aria-label="Profile status"
          className="grid min-w-0 grow basis-72 grid-cols-[0.88fr_1fr_1.06fr] gap-1 sm:flex sm:grow-0 sm:basis-auto"
        >
          {groups.map(({ value, label, count }) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              onClick={() => onScopeChange(value)}
              className="no-transition flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-x-1 rounded-lg border border-(--card-border) bg-(--card-bg) px-0.5 py-1 text-xs font-semibold text-secondary-wh40k hover:bg-(--hover-bg) aria-pressed:border-(--primary) aria-pressed:bg-[color-mix(in_srgb,var(--primary)_12%,var(--card-bg))] aria-pressed:text-primary-wh40k sm:px-2 sm:text-sm"
            >
              {label} <span className="tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      }
      activeCount={
        Number(!!searchTerm) +
        Number(roleFilter !== 'all') +
        Number(scope !== 'all')
      }
      onReset={() => {
        onSearchChange('')
        onRoleFilterChange('all')
        onScopeChange('all')
      }}
    />
  )
}
