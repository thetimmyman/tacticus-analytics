'use client'

import { useCallback, useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Card, CardContent } from '@tacticus/ui-kit'
import { AtlasResults } from './AtlasResults'
import { DataErrorBoundary } from '@/app/components/error/DataErrorBoundary'
import type { MetaFilterControls } from './MetaFilterBar'
import { RaritySetRow } from './RaritySetRow'
import { RosterROIWidget } from './RosterROIWidget'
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

type CurrentTeamsLookup = Record<string, { current_team?: string | null }>

type MetaAtlasTeamsTabProps = {
  filters: MetaFilters | null
  filtersLoading: boolean
  recsLoading: boolean
  heroMappings: HeroMappings
  rosterEntries: RosterInputEntry[]
  rosterRoiEntries: RosterRoiEntry[]
  rosterRoiLoading: boolean
  rosterRoiMessage?: string
  rosterError?: Error | null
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
  rosterError,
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
  // One batch override fetch avoids an N+1 from each PersonalPotentialView.
  const strengthOverrideRequests = useMemo(() => {
    if (!hasRoster) return []

    const requests: Array<{
      bossType: string
      bossName?: string
      metaTeam: string
    }> = []

    groupedByRaritySet.forEach((group) => {
      // Same logic as PersonalPotentialView.
      const bossData = group.main || group.prime1 || group.prime2
      if (!bossData) return

      // Same fallback chain as PersonalPotentialView.
      const targetTeamInfo = bossData.target_team_info
      const fallbackRec = bossData.recommendations?.[0]
      const metaTeam = targetTeamInfo?.meta_team ?? fallbackRec?.meta_team

      if (metaTeam && group.bossType) {
        requests.push({
          bossType: group.bossType,
          bossName: bossData.boss_name ?? undefined,
          metaTeam
        })
      }
    })

    return requests
  }, [groupedByRaritySet, hasRoster])

  const strengthOverridesBatch = usePlaybookStrengthOverridesBatch(
    strengthOverrideRequests,
    { enabled: hasRoster && strengthOverrideRequests.length > 0 }
  )

  const handleSelectBoss = useCallback((bossType: string) => {
    if (typeof document === 'undefined') return
    const target = document.querySelector(`[data-boss-type="${bossType}"]`)
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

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
          rosterError={rosterError}
          message={rosterRoiMessage}
        />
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
                viewMode={defaultViewMode}
                personalizationLoading={currentTeamsLoading}
                hasBattleHistory={Boolean(
                  currentTeamsLookup[group.bossType]?.current_team
                )}
                hasRoster={hasRoster}
                strengthOverridesLookup={strengthOverridesBatch.data}
              />
            ))}
          </div>
        </DataErrorBoundary>
      </AtlasResults>
    </div>
  )
}
