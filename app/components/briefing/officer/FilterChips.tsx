'use client'

import { LifeBuoy, TrendingUp, Award, List } from 'lucide-react'
import { cn } from '@tacticus/ui-kit'
import type { DisplayBuckets } from './PeopleToReviewList'

const filters = [
  { key: 'needsSupport', label: 'Needs support', icon: LifeBuoy },
  { key: 'teamUpgrades', label: 'Team upgrades', icon: TrendingUp },
  { key: 'doingGreat', label: 'Doing great', icon: Award },
  { key: 'all', label: 'All signals', icon: List }
] as const
export type BriefingFilter = keyof DisplayBuckets

export function FilterChips({
  active,
  buckets,
  onChange
}: {
  active: BriefingFilter
  buckets: DisplayBuckets
  onChange: (filter: BriefingFilter) => void
}) {
  return (
    <div
      className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
      role="group"
      aria-label="Filter members"
    >
      {filters.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === active}
          onClick={() => onChange(key)}
          className={cn(
            'flex min-h-11 min-w-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-left text-xs font-semibold transition-colors sm:gap-2 lg:min-h-14 lg:px-4 lg:text-sm',
            key === active
              ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] bg-(--card-bg) font-bold text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
              : 'border-(--card-border) bg-(--surface-well) text-secondary-wh40k hover:border-(--accent) hover:bg-(--hover-bg) hover:text-primary-wh40k'
          )}
        >
          <Icon
            className="hidden size-4 shrink-0 min-[380px]:block sm:hidden md:block lg:size-5"
            aria-hidden
          />
          <span>{label}</span>
          <span className="ml-auto text-base font-bold tabular-nums lg:text-xl">
            {buckets[key].length}
          </span>
        </button>
      ))}
    </div>
  )
}
