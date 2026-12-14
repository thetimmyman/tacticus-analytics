'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Card, CardContent } from '@tacticus/ui-kit'
import { AtlasResults } from './AtlasResults'
import { DataErrorBoundary } from '@/app/components/error/DataErrorBoundary'
import type { MetaFilterControls } from './MetaFilterBar'
import { RaritySetRow } from './RaritySetRow'
import type { SeasonTeam } from '../utils/team-ideas'
import { RosterROIWidget, type RetryAction } from './RosterROIWidget'
import type { RosterInputEntry } from '@/app/lib/meta/roster-input'
import type { BossData, MetaFilters, RosterRoiEntry } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import { usePlaybookStrengthOverridesBatch } from '../hooks/usePlaybookStrengthOverridesBatch'

type HeroMappings = Map<string, HeroMapping>

type GroupedBossEntry = {
  key: string
  raritySet: string
  bossName: string
  bossType: string
  main: BossData | null
  prime1: BossData | null
  prime2: BossData | null
}

type CurrentTeamsLookup = Record<string, SeasonTeam>

type MetaAtlasTeamsTabProps = {
  filters: MetaFilters | null
  filtersLoading: boolean
  recsLoading: boolean
  heroMappings: HeroMappings
  rosterEntries: RosterInputEntry[]
  rosterRoiEntries: RosterRoiEntry[]
  rosterRoiLoading: boolean
  rosterRoiMessage?: string
  rosterLoading?: boolean
  rosterError?: RetryAction
  historyError?: RetryAction
  ideasError?: RetryAction
  retryPlan?: () => unknown
  refreshingPlan?: boolean
  hasRoster: boolean
  abilityNotice?: string | null
  currentTeamsLoading: boolean
  currentTeamsLookup: CurrentTeamsLookup
  groupedByRaritySet: GroupedBossEntry[]
  displayBossCount: number
  availableMetaTeams: string[]
  availableRaritySets: string[]
  filterControls: MetaFilterControls
  currentSeason: string
  defaultViewMode?: 'global' | 'personal'
  showRosterRoi?: boolean
}

export function MetaAtlasTeamsTab({
  filters,
  filtersLoading,
  recsLoading,
  heroMappings,
  rosterEntries,
  rosterRoiEntries,
  rosterRoiLoading,
  rosterRoiMessage,
  rosterLoading,
  rosterError,
  historyError,
  ideasError,
  retryPlan,
  refreshingPlan,
  hasRoster,
  abilityNotice,
  currentTeamsLoading,
  currentTeamsLookup,
  groupedByRaritySet,
  displayBossCount,
  availableMetaTeams,
  availableRaritySets,
  filterControls,
  currentSeason,
  defaultViewMode = 'global',
  showRosterRoi = true
}: MetaAtlasTeamsTabProps) {
  const [loadPlans, setLoadPlans] = useState(false)
  const [requested, setRequested] = useState<{
    boss: string
    stage?: string | null
  } | null>(null)
  const visibleFights = useMemo(
    () =>
      new Set(
        groupedByRaritySet.flatMap((group) => [group.bossType, group.key])
      ),
    [groupedByRaritySet]
  )
  const reveal = useCallback((boss: string, stage?: string | null) => {
    const target = Array.from(
      document.querySelectorAll<HTMLElement>('[data-boss-type]')
    ).find(
      (el) =>
        el.dataset.bossType === boss &&
        (!stage || el.dataset.bossStage === stage)
    )
    if (!target) return false
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
    return true
  }, [])
  const handleSelectBoss = (boss: string, stage?: string | null) => {
    if (reveal(boss, stage)) {
      setRequested(null)
      return
    }
    filterControls.onBossFilterChange('')
    filterControls.onClearMetaTeams()
    filterControls.onSelectAllRaritySets()
    setRequested({ boss, stage })
  }
  useEffect(() => {
    if (
      !requested ||
      !visibleFights.has(
        requested.stage
          ? requested.stage + '|' + requested.boss
          : requested.boss
      )
    )
      return
    const id = requestAnimationFrame(() => {
      if (reveal(requested.boss, requested.stage)) setRequested(null)
    })
    return () => cancelAnimationFrame(id)
  }, [requested, reveal, visibleFights])

  // Defer playbook reads until a plan opens. The endpoint accepts up to 50 unique pairs.
  const strengthOverrideRequests = useMemo(() => {
    const pairs = new Map<
      string,
      { bossType: string; bossName: string; metaTeam: string }
    >()
    if (hasRoster && loadPlans)
      for (const group of groupedByRaritySet) {
        for (const fight of [group.main, group.prime1, group.prime2]) {
          if (!fight) continue
          const metaTeam =
            fight.target_team_info?.meta_team ??
            fight.recommendations[0]?.meta_team
          if (!metaTeam || !group.bossType) continue
          const key = group.bossType + ':' + metaTeam
          if (!pairs.has(key) && pairs.size < 50)
            pairs.set(key, {
              bossType: group.bossType,
              bossName: fight.boss_name,
              metaTeam
            })
        }
      }
    return Array.from(pairs.values())
  }, [groupedByRaritySet, hasRoster, loadPlans])
  const strengthOverridesBatch = usePlaybookStrengthOverridesBatch(
    strengthOverrideRequests
  )
  const overrides = useMemo(() => {
    if (strengthOverridesBatch.data) return strengthOverridesBatch.data
    if (!strengthOverridesBatch.isFetching) return undefined
    return new Map(
      strengthOverrideRequests.map((request) => [
        request.bossType + ':' + request.metaTeam,
        null
      ])
    )
  }, [
    strengthOverridesBatch.data,
    strengthOverridesBatch.isFetching,
    strengthOverrideRequests
  ])

  return (
    <div className="space-y-(--kit-gap)">
      {abilityNotice && (
        <Card className="bg-amber-500/10 border-amber-500/30">
          <CardContent className="py-3">
            <div className="flex items-start gap-2 text-sm text-primary-wh40k">
              <AlertTriangle className="w-4 h-4 text-primary-wh40k mt-0.5 shrink-0" />
              <span>{abilityNotice}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {showRosterRoi && (
        <RosterROIWidget
          entries={rosterRoiEntries}
          isLoading={rosterRoiLoading}
          heroMappings={heroMappings}
          onSelectBoss={handleSelectBoss}
          hasRoster={hasRoster}
          rosterLoading={rosterLoading}
          rosterError={rosterError}
          historyError={historyError}
          ideasError={ideasError}
          currentTeamsLookup={currentTeamsLookup}
          visibleFights={visibleFights}
          message={rosterRoiMessage}
        />
      )}

      {requested &&
        !recsLoading &&
        !visibleFights.has(
          requested.stage
            ? requested.stage + '|' + requested.boss
            : requested.boss
        ) && (
          <p role="status" className="p-2 text-sm text-secondary-wh40k">
            No matching fight in the current results.{' '}
            <button
              type="button"
              className="min-h-11 px-2 font-semibold text-(--accent)"
              onClick={() => setRequested(null)}
            >
              Dismiss
            </button>
          </p>
        )}
      <AtlasResults
        controls={filterControls}
        filters={filters}
        raritySets={availableRaritySets}
        teams={availableMetaTeams}
        season={currentSeason}
        count={displayBossCount}
        loading={filtersLoading || recsLoading}
      >
        <DataErrorBoundary fallbackMessage="Failed to load team recommendations">
          <div className="space-y-3">
            {groupedByRaritySet.map((group) => (
              <RaritySetRow
                key={group.key}
                raritySet={group.raritySet}
                bossName={group.bossName}
                bossType={group.bossType}
                main={group.main}
                prime1={group.prime1}
                prime2={group.prime2}
                heroMappings={heroMappings}
                rosterEntries={rosterEntries}
                viewMode={hasRoster ? defaultViewMode : 'global'}
                personalizationLoading={currentTeamsLoading}
                historyTeam={currentTeamsLookup[group.bossType]}
                onPlanOpen={() => setLoadPlans(true)}
                onRetry={retryPlan}
                refreshing={refreshingPlan}
                hasRoster={hasRoster}
                strengthOverridesLookup={overrides}
              />
            ))}
          </div>
        </DataErrorBoundary>
      </AtlasResults>
    </div>
  )
}
