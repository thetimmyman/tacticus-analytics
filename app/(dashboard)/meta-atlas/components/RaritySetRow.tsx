'use client'

import { useState } from 'react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import type { BossData } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import { AtlasBossPanel } from './AtlasBossPanel'
import { EncounterColumn } from './EncounterColumn'
import { PersonalPotentialView } from './PersonalPotentialView'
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
  hasBattleHistory,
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
  hasBattleHistory: boolean
  hasRoster: boolean
  strengthOverridesLookup?: StrengthOverridesLookup
}) {
  const headerData = main || prime1 || prime2
  const topTeam = headerData?.recommendations?.[0]
  const summary = topTeam
    ? `${headerData?.encounter_index ? `Prime ${headerData.encounter_index}` : 'Main'} · ${topTeam.meta_team || 'Custom'} · P90 ${formatNumber(Math.round(topTeam.damage_p90))} · ${formatNumber(topTeam.attack_count)} atk`
    : null

  const [selected, setSelected] = useState('Main')
  const encounters = [
    { label: 'Main', data: main },
    { label: 'Prime 1', data: prime1 },
    { label: 'Prime 2', data: prime2 }
  ].filter((entry): entry is { label: string; data: BossData } =>
    Boolean(entry.data)
  )
  const current =
    encounters.find((entry) => entry.label === selected) ?? encounters[0]

  const globalContent = (
    <div className="space-y-2">
      {encounters.length > 1 && current && (
        <div className="xl:hidden">
          <SegmentedToggle
            label={`Encounter for ${raritySet} ${bossName}`}
            className="w-full [&>button]:min-h-11 [&>button]:flex-1"
            value={current.label}
            onChange={setSelected}
            options={encounters.map(({ label }) => ({ label, value: label }))}
          />
        </div>
      )}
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

  const personalData = main || prime1 || prime2
  const personalContent = (
    <PersonalPotentialView
      data={personalData}
      loading={personalizationLoading}
      heroMappings={heroMappings}
      rosterEntries={rosterEntries}
      hasBattleHistory={hasBattleHistory}
      hasRoster={hasRoster}
      strengthOverridesLookup={strengthOverridesLookup}
    />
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
