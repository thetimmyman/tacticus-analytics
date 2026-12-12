'use client'

import { useId, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { getMetaTeamBadgeClasses } from '@/app/lib/meta/meta-team-styling'
import {
  FACTIONS,
  GRAND_ALLIANCES,
  RANK_TIERS,
  RARITIES
} from '../_lib/roster-constants'
import type { RosterFiltersApi } from '../_lib/useRosterFilters'

/** Use the same theme-aware native arrow as the other report filters. */
export function RosterSelect({
  value,
  onChange,
  ariaLabel,
  className = '',
  children
}: {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel}
        className="h-11 w-full appearance-none truncate rounded-lg border border-(--card-border) bg-(--input-bg) py-0 pl-2 text-base text-(--input-text) sm:text-sm"
      >
        {children}
      </select>
    </div>
  )
}

function activeSecondaryFilterCount(rf: RosterFiltersApi) {
  return (
    [
      rf.factionFilter,
      rf.allianceFilter,
      rf.rarityFilter,
      rf.rankTierFilter,
      rf.abilityMinFilter,
      rf.abilityMaxFilter
    ].filter(Boolean).length + (rf.metaTeamFilter.length > 0 ? 1 : 0)
  )
}

/** On phones only search and the toggle show until expanded. */
export function RosterFilterBar({ rf }: { rf: RosterFiltersApi }) {
  const errorId = useId()
  const invalidRange = Boolean(
    rf.abilityMinFilter &&
    rf.abilityMaxFilter &&
    Number(rf.abilityMinFilter) > Number(rf.abilityMaxFilter)
  )
  const activeSecondaryCount = activeSecondaryFilterCount(rf)
  const activeCount = activeSecondaryCount + (rf.searchTerm.trim() ? 1 : 0)

  const clearAll = () => {
    rf.setSearchTerm('')
    rf.setFactionFilter('')
    rf.setAllianceFilter('')
    rf.setRarityFilter('')
    rf.setRankTierFilter('')
    rf.setAbilityMinFilter('')
    rf.setAbilityMaxFilter('')
    rf.setMetaTeamFilter([])
  }

  return (
    <div className="min-w-0">
      <FilterBar
        inlineSearch
        search={
          <div className="relative min-w-0 flex-1 basis-36">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              type="search"
              placeholder="Find a character"
              aria-label="Search characters"
              value={rf.searchTerm}
              onChange={(event) => rf.setSearchTerm(event.target.value)}
              className="input-wh40k h-11 w-full py-0 pl-9"
            />
          </div>
        }
        secondaryLabel="Filters"
        secondaryOpenOnWide
        activeSecondaryCount={activeSecondaryCount}
        activeCount={activeCount}
        onReset={clearAll}
        secondaryFilters={
          <div className="flex w-full flex-col gap-2">
            <div className="grid grid-cols-2 gap-2 max-[360px]:grid-cols-1 sm:flex sm:flex-wrap sm:items-center">
              <RosterSelect
                value={rf.factionFilter}
                onChange={rf.setFactionFilter}
                ariaLabel="Faction"
                className="sm:w-44"
              >
                <option value="">All Factions</option>
                {FACTIONS.map((faction) => (
                  <option key={faction.id} value={faction.id}>
                    {faction.label}
                  </option>
                ))}
              </RosterSelect>
              <RosterSelect
                value={rf.allianceFilter}
                onChange={rf.setAllianceFilter}
                ariaLabel="Alliance"
                className="sm:w-40"
              >
                <option value="">All Alliances</option>
                {GRAND_ALLIANCES.map((alliance) => (
                  <option key={alliance} value={alliance}>
                    {alliance}
                  </option>
                ))}
              </RosterSelect>
              <RosterSelect
                value={rf.rarityFilter}
                onChange={rf.setRarityFilter}
                ariaLabel="Rarity"
                className="sm:w-36"
              >
                <option value="">All Rarities</option>
                {RARITIES.map((rarity) => (
                  <option key={rarity} value={rarity}>
                    {rarity}
                  </option>
                ))}
              </RosterSelect>
              <RosterSelect
                value={rf.rankTierFilter}
                onChange={rf.setRankTierFilter}
                ariaLabel="Rank tier"
                className="sm:w-36"
              >
                {RANK_TIERS.map((tier) => (
                  <option key={tier.value} value={tier.value}>
                    {tier.label}
                  </option>
                ))}
              </RosterSelect>
              <div className="col-span-full flex flex-wrap items-center gap-1.5">
                <span className="whitespace-nowrap text-xs text-secondary-wh40k">
                  Avg. ability level
                </span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-invalid={invalidRange}
                  aria-describedby={invalidRange ? errorId : undefined}
                  placeholder="Min"
                  aria-label="Minimum ability level"
                  value={rf.abilityMinFilter}
                  onChange={(event) =>
                    rf.setAbilityMinFilter(event.target.value)
                  }
                  className="input-wh40k h-11 w-16 px-1 py-0 text-center"
                />
                <span className="text-secondary-wh40k">-</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-invalid={invalidRange}
                  aria-describedby={invalidRange ? errorId : undefined}
                  placeholder="Max"
                  aria-label="Maximum ability level"
                  value={rf.abilityMaxFilter}
                  onChange={(event) =>
                    rf.setAbilityMaxFilter(event.target.value)
                  }
                  className="input-wh40k h-11 w-16 px-1 py-0 text-center"
                />
              </div>
            </div>
            {invalidRange && (
              <p
                role="alert"
                id={errorId}
                className="text-sm font-medium text-primary-wh40k"
              >
                Minimum ability level must be at or below the maximum.
              </p>
            )}
            {!rf.metaTeamsLoading && rf.metaTeams.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="whitespace-nowrap text-xs text-secondary-wh40k">
                  Meta teams
                </span>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {rf.metaTeams.map((team) => (
                    <button
                      key={team.id}
                      type="button"
                      aria-pressed={rf.metaTeamFilter.includes(team.id)}
                      onClick={() => {
                        rf.setMetaTeamFilter((previous) =>
                          previous.includes(team.id)
                            ? previous.filter((id) => id !== team.id)
                            : [...previous, team.id]
                        )
                      }}
                      className={`min-h-11 rounded-lg border px-2 py-1 text-sm font-medium ${getMetaTeamBadgeClasses(team.team_name, rf.metaTeamFilter.includes(team.id))}`}
                    >
                      {team.team_name}
                    </button>
                  ))}
                  {rf.metaTeamFilter.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => rf.setMetaTeamFilter([])}
                        className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
                      >
                        Clear
                      </button>
                      {rf.metaHeroesLoading ? (
                        <span className="text-xs text-secondary-wh40k">
                          Loading...
                        </span>
                      ) : (
                        <span className="text-xs text-secondary-wh40k">
                          ({rf.teamCount} teams, {rf.expandedHeroNames.size}{' '}
                          heroes)
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        }
      />
    </div>
  )
}
