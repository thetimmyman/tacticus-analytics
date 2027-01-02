'use client'

import { useState } from 'react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import type { BossData } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import { AtlasBossPanel } from './AtlasBossPanel'
import { EncounterColumn } from './EncounterColumn'
import { TeamIdea } from './TeamIdea'
import { matchesEncounter, type SeasonTeam } from '../utils/team-ideas'
import type { RosterInputEntry } from '@/app/lib/meta/roster-input'
import type { StrengthOverridesLookup } from '../hooks/usePlaybookStrengthOverridesBatch'

type HeroMappings = Map<string, HeroMapping>

export function RaritySetRow({
  raritySet,
  bossName,
  bossType,
  main,
  prime1,
  prime2,
  heroMappings,
  rosterEntries,
  viewMode,
  personalizationLoading,
  historyTeam,
  onPlanOpen,
  onRetry,
  refreshing,
  hasRoster,
  strengthOverridesLookup
}: {
  raritySet: string
  bossName: string
  bossType: string
  main: BossData | null
  prime1: BossData | null
  prime2: BossData | null
  heroMappings: HeroMappings
  rosterEntries: RosterInputEntry[]
  viewMode: 'global' | 'personal'
  personalizationLoading: boolean
  historyTeam?: SeasonTeam
  onPlanOpen?: () => void
  onRetry?: () => unknown
  refreshing?: boolean
  hasRoster: boolean
  strengthOverridesLookup?: StrengthOverridesLookup
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const encounters = [
    { label: 'Main', data: main },
    { label: 'Prime 1', data: prime1 },
    { label: 'Prime 2', data: prime2 }
  ].filter((entry): entry is { label: string; data: BossData } =>
    Boolean(entry.data)
  )
  const current =
    encounters.find((entry) => entry.label === selected) ??
    (viewMode === 'personal'
      ? encounters.find((entry) => matchesEncounter(entry.data, historyTeam))
      : null) ??
    encounters[0]
  const topTeam = current?.data.recommendations[0]
  const summary = topTeam
    ? `Top lineup · ${topTeam.meta_team ? topTeam.meta_team + ' · ' : ''}${formatNumber(topTeam.planning_damage)} ${topTeam.evidence.typical ? 'typical damage' : 'median damage, not ranked'}`
    : null

  const picker = encounters.length > 1 && current && (
    <SegmentedToggle
      label={`Encounter for ${raritySet} ${bossName}`}
      className="w-full [&>button]:min-h-11 [&>button]:flex-1"
      value={current.label}
      onChange={setSelected}
      options={encounters.map(({ label }) => ({ label, value: label }))}
    />
  )
  const globalContent = (
    <div className="space-y-2">
      {picker && <div className="xl:hidden">{picker}</div>}
      <div
        className={`grid min-w-0 grid-cols-1 gap-(--kit-gap) ${encounters.length === 3 ? 'xl:grid-cols-3' : encounters.length === 2 ? 'xl:grid-cols-2' : ''}`}
      >
        {encounters.map(({ label, data }) => (
          <div
            key={label}
            className={
              current?.label === label ? 'min-w-0' : 'hidden min-w-0 xl:block'
            }
          >
            <EncounterColumn
              bossData={data}
              encounterLabel={label === 'Main' ? 'Main Boss' : label}
              heroMappings={heroMappings}
            />
          </div>
        ))}
      </div>
    </div>
  )

  const personalContent = current && (
    <div className="min-w-0 space-y-2">
      <div className="max-w-md">{picker}</div>
      <TeamIdea
        key={current.label}
        data={current.data}
        loading={personalizationLoading}
        heroMappings={heroMappings}
        rosterEntries={rosterEntries}
        hasBattleHistory={matchesEncounter(current.data, historyTeam)}
        hasRoster={hasRoster}
        onPlanOpen={onPlanOpen}
        onRetry={onRetry}
        refreshing={refreshing}
        strengthOverridesLookup={strengthOverridesLookup}
      />
    </div>
  )

  return (
    <AtlasBossPanel
      bossName={bossName}
      bossType={bossType}
      stage={raritySet}
      summary={viewMode === 'personal' ? summary : null}
    >
      <div className="min-w-0 p-2 sm:p-(--kit-pad)">
        {viewMode === 'personal' ? personalContent : globalContent}
      </div>
    </AtlasBossPanel>
  )
}
