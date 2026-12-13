'use client'

import { useState } from 'react'
import { ChevronDown, SlidersHorizontal, Target } from 'lucide-react'
import { getMetaTeamBadgeClasses } from '@/app/lib/meta/meta-team-styling'
import {
  META_BADGE_NAMES,
  type MetaBadgeName
} from '@/app/lib/meta/meta-team-names'
import { BossSearchCombobox } from './BossSearchCombobox'
import type { CurrentSeasonBoss } from '../types'

// Archetype glossary typed against canonical badge names, so renames fail to compile.
const META_TEAM_GLOSSARY: ReadonlyArray<{
  label: MetaBadgeName
  description: string
}> = [
  { label: 'Admech', description: 'AdMech teams built around Exitor-Rho' },
  { label: "Neuro / Z'Kar", description: "Teams with Neurothrope or Z'Kar" },
  {
    label: 'Double Howl',
    description: "Double-howl buff teams with Aun'shi and Ragnar"
  },
  {
    label: 'Orkz',
    description: 'Da Boyzzz WAAAGH with Snotflogga and Boss Gulgortz'
  },
  { label: 'Custodes', description: 'Teams with Trajann and Kariyan' },
  { label: 'Helbrecht', description: 'High Marshal Helbrecht teams' },
  { label: 'Forcasmo', description: 'Teams with Asmodai and Forcas' }
]

// Badges without a trigger-hero definition, derived so the footnote stays in sync.
const GLOSSARY_LABELS = new Set<string>(
  META_TEAM_GLOSSARY.map((entry) => entry.label)
)
const UNDESCRIBED_BADGES = META_BADGE_NAMES.filter(
  (name) => !GLOSSARY_LABELS.has(name)
)

export type MetaFilterBarProps = {
  bossFilter: string
  onBossFilterChange: (value: string) => void
  showAllBosses: boolean
  onToggleShowAll: () => void
  raritySets: string[]
  selectedRaritySets: Set<string>
  onToggleRaritySet: (raritySet: string) => void
  onSelectAllRaritySets: () => void
  onClearRaritySets: () => void
  metaTeams: string[]
  selectedMetaTeams: Set<string>
  onToggleMetaTeam: (team: string) => void
  onClearMetaTeams: () => void
  displayBossCount: number
  currentSeason?: string | null
  currentSeasonBosses?: CurrentSeasonBoss[]
  allBosses?: string[]
  busy?: boolean
  failure?: { retry: () => unknown; refreshing: boolean }
}

export type MetaFilterControls = Pick<
  MetaFilterBarProps,
  | 'bossFilter'
  | 'onBossFilterChange'
  | 'showAllBosses'
  | 'onToggleShowAll'
  | 'selectedRaritySets'
  | 'onToggleRaritySet'
  | 'onSelectAllRaritySets'
  | 'onClearRaritySets'
  | 'selectedMetaTeams'
  | 'onToggleMetaTeam'
  | 'onClearMetaTeams'
  | 'displayBossCount'
  | 'failure'
>

export function MetaFilterBar({
  bossFilter,
  onBossFilterChange,
  showAllBosses,
  onToggleShowAll,
  raritySets,
  selectedRaritySets,
  onToggleRaritySet,
  onSelectAllRaritySets,
  onClearRaritySets,
  metaTeams,
  selectedMetaTeams,
  onToggleMetaTeam,
  onClearMetaTeams,
  displayBossCount,
  currentSeason,
  currentSeasonBosses = [],
  allBosses = [],
  busy = false
}: MetaFilterBarProps) {
  // `null` = undecided: collapsed unless a non-default filter (e.g. a shared link) opens it.
  const [expanded, setExpanded] = useState<boolean | null>(null)
  const hasEveryRaritySet =
    raritySets.length > 0 &&
    selectedRaritySets.size === raritySets.length &&
    raritySets.every((raritySet) => selectedRaritySets.has(raritySet))
  const hasRarityFilter =
    raritySets.length > 0 && selectedRaritySets.size > 0 && !hasEveryRaritySet
  const canSelectAllRaritySets = raritySets.length > 0 && !hasEveryRaritySet
  const hasNonDefaultFilters = selectedMetaTeams.size > 0 || hasRarityFilter
  const isExpanded = expanded ?? hasNonDefaultFilters

  const activeFilterCount =
    selectedMetaTeams.size + (hasRarityFilter ? selectedRaritySets.size : 0)

  const categories = Array.from(new Set([...metaTeams, ...selectedMetaTeams]))
  const getRaritySetColor = (selected: boolean) =>
    selected
      ? 'bg-(--accent) text-on-accent-wh40k border-(--accent)'
      : 'border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg)'

  return (
    <>
      <div className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-2 sm:p-(--kit-pad)">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <BossSearchCombobox
            bosses={currentSeasonBosses}
            currentSeasonBosses={currentSeasonBosses}
            allBosses={allBosses}
            selectedBoss={null}
            onSelectBoss={() => {}}
            searchValue={bossFilter}
            onSearchChange={onBossFilterChange}
            showAllBosses={showAllBosses}
            onToggleShowAll={onToggleShowAll}
            currentSeason={currentSeason}
            placeholder="Search bosses"
          />

          <div
            role="status"
            className="order-last flex min-w-0 basis-full items-center gap-1.5 px-1 text-xs wrap-anywhere text-secondary-wh40k sm:order-0 sm:ml-auto sm:basis-auto"
          >
            <Target aria-hidden="true" className="size-4 shrink-0" />
            <span>
              {busy
                ? 'Finding teams…'
                : `${displayBossCount} boss${displayBossCount === 1 ? '' : 'es'}`}
              {currentSeason && ` · Season ${currentSeason}`}
              {hasRarityFilter &&
                ` · ${Array.from(selectedRaritySets).join(', ')}`}
              {selectedMetaTeams.size > 0 &&
                ` · ${Array.from(selectedMetaTeams).join(', ')}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(!isExpanded)}
            aria-expanded={isExpanded}
            aria-controls="meta-filter-panel"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2 sm:px-2.5 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) sm:flex-none"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">Filters</span>
            {activeFilterCount > 0 && (
              <span className="rounded-md bg-(--accent) px-1.5 py-0.5 text-xs font-semibold text-on-accent-wh40k">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown
              aria-hidden="true"
              className={`hidden h-3.5 w-3.5 transition-transform sm:block ${isExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* Keep the glossary and chips mounted on collapse. */}
        <div id="meta-filter-panel" className={isExpanded ? '' : 'hidden'}>
          <div className="mt-2 flex flex-wrap gap-2 border-t border-(--card-border) pt-2">
            <span className="text-sm text-secondary-wh40k self-center mr-2">
              Stages
            </span>
            {raritySets.map((rs) => (
              <button
                key={rs}
                type="button"
                onClick={() => onToggleRaritySet(rs)}
                aria-pressed={selectedRaritySets.has(rs)}
                className={`min-h-11 min-w-11 px-2 py-1 rounded-lg text-sm font-medium no-transition border ${getRaritySetColor(selectedRaritySets.has(rs))}`}
              >
                {rs}
              </button>
            ))}
            {canSelectAllRaritySets && (
              <button
                type="button"
                onClick={onSelectAllRaritySets}
                className="min-h-11 px-3 py-1 text-xs rounded-lg bg-(--card-bg) text-secondary-wh40k border border-(--card-border) hover:bg-(--hover-bg) hover:text-primary-wh40k"
              >
                Select All
              </button>
            )}
            {hasEveryRaritySet && (
              <button
                type="button"
                onClick={onClearRaritySets}
                className="min-h-11 px-3 py-1 text-xs rounded-lg bg-(--card-bg) text-secondary-wh40k border border-(--card-border) hover:bg-(--hover-bg) hover:text-primary-wh40k"
              >
                Clear
              </button>
            )}
          </div>

          {categories.length > 0 && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <span className="text-sm text-secondary-wh40k self-center mr-2">
                  Team categories
                </span>
                {categories.map((team) => (
                  <button
                    key={team}
                    type="button"
                    onClick={() => onToggleMetaTeam(team)}
                    aria-pressed={selectedMetaTeams.has(team)}
                    className={`min-h-11 min-w-11 px-2 py-1 text-xs rounded-lg font-medium no-transition border wrap-anywhere ${getMetaTeamBadgeClasses(team, selectedMetaTeams.has(team))}`}
                  >
                    {team}
                  </button>
                ))}
                {selectedMetaTeams.size > 0 && (
                  <button
                    type="button"
                    onClick={onClearMetaTeams}
                    aria-label="Clear categories"
                    className="min-h-11 px-3 py-1 text-xs rounded-lg bg-(--card-bg) text-secondary-wh40k border border-(--card-border) hover:bg-(--hover-bg) hover:text-primary-wh40k"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Native <details>: CSS-only, no client state. */}
              <details className="group">
                <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1.5 text-xs text-secondary-wh40k transition-colors hover:bg-(--hover-bg) hover:text-primary-wh40k list-none [&::-webkit-details-marker]:hidden">
                  <ChevronDown
                    aria-hidden="true"
                    className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
                  />
                  Categories and match types
                </summary>

                <div className="mt-3 space-y-3 rounded-lg border border-(--card-border) bg-(--card-bg) p-3">
                  <div className="space-y-2">
                    {META_TEAM_GLOSSARY.map(({ label, description }) => (
                      <div key={label} className="flex items-center gap-3">
                        <span
                          className={`inline-flex min-w-[92px] shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-2 py-1 text-xs font-medium ${getMetaTeamBadgeClasses(label, false)}`}
                        >
                          {label}
                        </span>
                        <span className="text-xs text-secondary-wh40k">
                          {description}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k">
                    <p className="font-medium text-primary-wh40k">
                      Match types
                    </p>
                    <p>
                      <strong className="text-primary-wh40k">Any</strong>{' '}
                      matches teams with at least one trigger hero
                    </p>
                    <p>
                      <strong className="text-primary-wh40k">All</strong>{' '}
                      matches teams requiring all specified heroes
                    </p>
                    <p>
                      <strong className="text-primary-wh40k">Exact</strong>{' '}
                      matches teams matching exactly the specified composition
                    </p>
                  </div>

                  {UNDESCRIBED_BADGES.length > 0 && (
                    <p className="border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k">
                      Other categories include {UNDESCRIBED_BADGES.join(', ')}.
                    </p>
                  )}
                </div>
              </details>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
