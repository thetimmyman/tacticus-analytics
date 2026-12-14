'use client'

import { useId, useRef, useState } from 'react'
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  ChevronDown,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogTrigger,
  RadixDialogTitle,
  RadixDialogDescription,
  RadixDialogClose
} from '@tacticus/ui-kit/radix-dialog'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import {
  MIN_PROGRESSION_OPTIONS,
  MIN_RANK_OPTIONS,
  TIER_LABELS,
  type HeroMappingInfo
} from './guild-teams-shared'
import { TeamPortrait } from './components/TeamPortrait'
import { defaultFilters, type TeamOrder, type TeamFilters } from './team-rows'

interface Selection {
  heroes: RaidTeamHero[]
  catalog: Record<string, HeroMappingInfo>
  selected: Set<string> | null
  score: (ids: Set<string> | null) => void
}

interface ToolbarProps extends Selection {
  filters: TeamFilters
  filter: (next: TeamFilters) => void
  order: TeamOrder
  sort: (next: TeamOrder) => void
  matching: number
  total: number
}

const field =
  'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2.5 text-sm font-medium text-primary-wh40k placeholder:text-secondary-wh40k'
const toggle =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2.5 text-sm font-semibold text-secondary-wh40k hover:text-primary-wh40k hover:inset-ring-1 aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]'
const label = 'grid min-w-0 gap-1 text-xs font-medium text-secondary-wh40k'

function ScoreControls({ heroes, catalog, selected, score }: Selection) {
  const core = heroes.filter((h) => h.tier === 'core')
  const onlyCore =
    selected != null &&
    selected.size === core.length &&
    core.every((h) => selected.has(h.unitId))
  const count = selected?.size ?? heroes.length
  function change(id: string) {
    const next = new Set(selected ?? heroes.map((h) => h.unitId))
    if (next.has(id)) {
      if (next.size === 1) return
      next.delete(id)
    } else next.add(id)
    score(next.size === heroes.length ? null : next)
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2">
      <span
        className="mr-auto text-xs font-medium text-secondary-wh40k"
        role="status"
      >
        Scoring {count} of {heroes.length}
      </span>
      <div
        role="group"
        aria-label="Scoring heroes"
        className="flex min-w-0 flex-wrap items-center gap-0.5 rounded-xl border border-(--card-border) bg-(--surface-well) p-0.5"
      >
        <button
          type="button"
          className={toggle}
          aria-pressed={selected == null}
          onClick={() => score(null)}
        >
          All
        </button>
        {core.length > 0 && core.length < heroes.length && (
          <button
            type="button"
            className={toggle}
            aria-pressed={onlyCore}
            onClick={() => score(new Set(core.map((h) => h.unitId)))}
          >
            Core
          </button>
        )}
        <RadixDialog>
          <RadixDialogTrigger
            type="button"
            className={toggle}
            aria-label="Choose scoring heroes"
            aria-pressed={!!selected && !onlyCore}
          >
            Choose
            <ChevronDown className="size-3.5" aria-hidden />
          </RadixDialogTrigger>
          <RadixDialogContent className="flex max-h-[min(44rem,calc(100dvh-2rem))] max-w-xl flex-col gap-3 overflow-hidden">
            <div className="shrink-0 pr-9">
              <RadixDialogTitle>Choose scoring heroes</RadixDialogTitle>
              <RadixDialogDescription>
                Pick at least one character. The roster still shows the full
                team.
              </RadixDialogDescription>
            </div>
            <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-1">
              {(['core', 'secondary', 'tertiary'] as const).map((tier) => {
                const group = heroes.filter((hero) => hero.tier === tier)
                return group.length > 0 ? (
                  <div key={tier}>
                    <h3 className="mb-1.5 text-sm font-semibold">
                      {TIER_LABELS[tier]}
                    </h3>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {group.map((hero) => {
                        const mapping = catalog[hero.unitId]
                        const name = mapping?.display_name ?? hero.displayName
                        const active =
                          selected == null || selected.has(hero.unitId)
                        return (
                          <button
                            type="button"
                            key={hero.unitId}
                            aria-pressed={active}
                            aria-disabled={active && count === 1}
                            onClick={() => change(hero.unitId)}
                            className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-(--card-border) p-1.5 text-left text-sm font-medium hover:inset-ring-1 aria-pressed:border-(--accent) aria-pressed:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]"
                          >
                            <TeamPortrait
                              name={name}
                              unitId={hero.unitId}
                              icon={mapping?.web_icon_url}
                              className="size-9"
                            />
                            <span className="min-w-0 flex-1 wrap-anywhere">
                              {name}
                            </span>
                            <span
                              className={
                                'flex size-5 shrink-0 items-center justify-center rounded border ' +
                                (active
                                  ? 'border-(--accent) bg-(--accent) text-on-accent-wh40k'
                                  : 'border-(--text-secondary)')
                              }
                            >
                              {active && (
                                <Check aria-hidden className="size-4" />
                              )}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : null
              })}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-t border-(--card-border) pt-2">
              <button
                className={toggle}
                type="button"
                onClick={() => score(null)}
              >
                Select all
              </button>
              <RadixDialogClose className="min-h-11 rounded-lg bg-(--accent) px-3 text-sm font-semibold text-on-accent-wh40k">
                Done · {count}/{heroes.length}
              </RadixDialogClose>
            </div>
          </RadixDialogContent>
        </RadixDialog>
      </div>
    </div>
  )
}

export function GuildTeamsToolbar(props: ToolbarProps) {
  const { heroes, catalog, filters, filter, order, sort, matching, total } =
    props
  const [expanded, setExpanded] = useState(false)
  const group = useId()
  const search = useRef<HTMLInputElement>(null)
  const active = [
    MIN_PROGRESSION_OPTIONS.find(
      (option) => filters.rarity && option.value === filters.rarity
    )?.label,
    MIN_RANK_OPTIONS.find(
      (option) => filters.rank && option.value === filters.rank
    )?.label,
    filters.role !== 'all' ? filters.role : null
  ].filter(Boolean)
  const descending = order.direction === 'desc'
  const direction = descending ? 'Descending' : 'Ascending'
  const Icon = descending ? ArrowDownWideNarrow : ArrowUpNarrowWide
  return (
    <div className="min-w-0 space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5">
      <div className="grid min-w-0 items-center gap-2 lg:grid-cols-[minmax(15rem,1fr)_minmax(17rem,1fr)] xl:grid-cols-[minmax(15rem,1fr)_minmax(16rem,1fr)_auto]">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              ref={search}
              type="search"
              value={filters.search}
              onChange={(e) =>
                filter({ ...filters, search: e.currentTarget.value })
              }
              placeholder="Search player..."
              aria-label="Search player"
              className={
                field + ' pl-8! pr-9! [&::-webkit-search-cancel-button]:hidden'
              }
            />
            {filters.search && (
              <button
                type="button"
                aria-label="Clear search"
                className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-lg hover:bg-(--hover-bg)"
                onClick={() => {
                  search.current?.focus()
                  filter({ ...filters, search: '' })
                }}
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <button
            type="button"
            className={toggle + ' border border-(--card-border)'}
            aria-expanded={expanded}
            aria-controls={group}
            onClick={() => setExpanded((v) => !v)}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filters{active.length ? ' (' + active.length + ')' : ''}
          </button>
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-secondary-wh40k">
            <span>Sort</span>
            <select
              aria-label="Sort members by"
              value={order.key}
              className={field}
              onChange={(e) =>
                sort({
                  key: e.currentTarget.value,
                  direction: e.currentTarget.value === 'name' ? 'asc' : 'desc'
                })
              }
            >
              <option value="name">Player name</option>
              <option value="team_score">Team score</option>
              <optgroup label="Character">
                {heroes.map((h) => (
                  <option key={h.unitId} value={h.unitId}>
                    {catalog[h.unitId]?.display_name ?? h.displayName}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <button
            type="button"
            className={toggle + ' border border-(--card-border)'}
            onClick={() =>
              sort({ ...order, direction: descending ? 'asc' : 'desc' })
            }
            aria-label={
              direction + '. Sort ' + (descending ? 'ascending' : 'descending')
            }
            title={direction}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        </div>
        <div className="lg:col-span-full xl:col-auto">
          <ScoreControls {...props} />
        </div>
      </div>
      <div hidden={!expanded} id={group}>
        <div className="grid items-end gap-2 border-t border-(--card-border) pt-2 sm:grid-cols-3">
          <label className={label}>
            Minimum rarity
            <select
              className={field}
              value={filters.rarity}
              onChange={(e) =>
                filter({ ...filters, rarity: Number(e.currentTarget.value) })
              }
            >
              {MIN_PROGRESSION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Minimum rank
            <select
              className={field}
              value={filters.rank}
              onChange={(e) =>
                filter({ ...filters, rank: Number(e.currentTarget.value) })
              }
            >
              {MIN_RANK_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Role
            <select
              className={field}
              value={filters.role}
              onChange={(e) =>
                filter({ ...filters, role: e.currentTarget.value })
              }
            >
              <option value="all">Any role</option>
              <option value="leader">Leader</option>
              <option value="officer">Officer</option>
              <option value="member">Member</option>
            </select>
          </label>
        </div>
        <p className="mt-2 text-xs text-secondary-wh40k">
          One character on the team must meet both limits. Changing the scoring
          group only affects scores.
        </p>
      </div>
      <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-3 text-xs text-secondary-wh40k">
        <span role="status" className="tabular-nums">
          {matching === total ? total : matching + ' of ' + total}{' '}
          {total === 1 ? 'member' : 'members'}
          {!expanded && active.length ? ' · ' + active.join(' · ') : ''}
        </span>
        {(active.length > 0 || filters.search) && (
          <button
            type="button"
            className="min-h-11 rounded-lg px-2 font-semibold hover:text-primary-wh40k hover:inset-ring-1"
            onClick={() => {
              filter(defaultFilters)
              search.current?.focus()
            }}
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  )
}
