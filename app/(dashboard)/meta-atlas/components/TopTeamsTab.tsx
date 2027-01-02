'use client'

import { AtlasLineup } from './AtlasLineup'
import { AtlasBossPanel, bossPanelId } from './AtlasBossPanel'
import { AtlasResults } from './AtlasResults'
import { formatNumber } from '@tacticus/app-core/formatters'
import { DataErrorBoundary } from '@/app/components/error/DataErrorBoundary'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getMetaTeamColorClasses } from '@/app/lib/meta/meta-team-styling'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { MetaFilterControls } from './MetaFilterBar'
import { PlayersChip } from './TeamCard'
import { fightVerdict } from '../utils/fight-verdict'
import type { BossData, MetaFilters } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'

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

type TopTeamsTabProps = {
  filters: MetaFilters | null
  filtersLoading: boolean
  recsLoading: boolean
  heroMappings: HeroMappings
  groupedByRaritySet: GroupedBossEntry[]
  displayBossCount: number
  availableMetaTeams: string[]
  availableRaritySets: string[]
  filterControls: MetaFilterControls
  currentSeason: string
  /** Opens this boss in the detailed view. */
  onOpenBoss: (panelId: string) => void
}

function CompactEncounter({
  data,
  label,
  heroMappings,
  onOpen
}: {
  data: BossData
  label: string
  heroMappings: HeroMappings
  onOpen: () => void
}) {
  const topRec = data.recommendations[0]
  if (!topRec) return null
  const prime = data.encounter_index > 0
  const verdict = fightVerdict(data)
  const { typical, recorded } = topRec.evidence
  return (
    <div className="flex min-w-0 flex-col gap-2 p-2 sm:p-(--kit-pad)">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 lg:min-h-8">
        {prime && (
          <BossPortrait
            bossName={data.boss_name}
            lookupName={data.boss_lookup_name}
            size="small"
            variant="icon"
            className="shrink-0"
          />
        )}
        <span className="text-xs font-semibold text-secondary-wh40k">
          {label}
        </span>
        {prime && (
          <span className="min-w-0 text-sm font-semibold wrap-anywhere text-primary-wh40k">
            {getBossDisplayName(data.boss_name)}
          </span>
        )}
        <span className="ml-auto">
          <PlayersChip rec={topRec} />
        </span>
      </div>
      <AtlasLineup rec={topRec} heroMappings={heroMappings} />
      <p className="text-xs leading-snug text-secondary-wh40k">
        <strong className="text-primary-wh40k">{verdict.headline}.</strong>{' '}
        {verdict.detail}
      </p>
      <button
        type="button"
        onClick={onOpen}
        className="-my-1 min-h-11 self-start text-sm font-medium text-(--accent) underline-offset-4 hover:underline"
      >
        {verdict.others > 0
          ? `See the ${verdict.others === 1 ? 'other' : `${verdict.others} others`}`
          : 'See swaps and replays'}
        <span className="sr-only">
          {' '}
          for {label} {getBossDisplayName(data.boss_name)}
        </span>
      </button>
      <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k tabular-nums">
        {topRec.meta_team && (
          <span
            className={`mr-auto rounded-md border px-1.5 py-0.5 font-medium wrap-anywhere ${getMetaTeamColorClasses(topRec.meta_team, false)}`}
          >
            {topRec.meta_team}
          </span>
        )}
        <span className="ml-auto">
          {typical ? 'Typical hit' : 'Median hit'}{' '}
          <b className="text-sm text-primary-wh40k">
            {formatNumber(Math.round(typical ?? recorded.median ?? 0))}
          </b>
        </span>
      </div>
    </div>
  )
}

export function TopTeamsTab({
  filters,
  filtersLoading,
  recsLoading,
  heroMappings,
  groupedByRaritySet,
  displayBossCount,
  availableMetaTeams,
  availableRaritySets,
  filterControls,
  currentSeason,
  onOpenBoss
}: TopTeamsTabProps) {
  return (
    <div className="space-y-(--kit-gap)">
      <AtlasResults
        controls={filterControls}
        filters={filters}
        raritySets={availableRaritySets}
        teams={availableMetaTeams}
        season={currentSeason}
        count={displayBossCount}
        loading={filtersLoading || recsLoading}
      >
        <DataErrorBoundary fallbackMessage="Failed to load top teams">
          <div className="space-y-(--kit-gap)">
            {groupedByRaritySet.map((group) => {
              const encounters = [
                { data: group.main, label: 'Main' },
                { data: group.prime1, label: 'Prime 1' },
                { data: group.prime2, label: 'Prime 2' }
              ].filter(
                (entry): entry is { data: BossData; label: string } =>
                  entry.data !== null && entry.data.recommendations.length > 0
              )
              if (!encounters.length) return null
              return (
                <AtlasBossPanel
                  key={group.key}
                  bossName={group.bossName}
                  bossType={group.bossType}
                  stage={group.raritySet}
                >
                  <div
                    className={`grid min-w-0 grid-cols-1 divide-y divide-(--card-border) lg:divide-x lg:divide-y-0 ${encounters.length === 3 ? 'lg:grid-cols-3' : encounters.length === 2 ? 'lg:grid-cols-2' : ''}`}
                  >
                    {encounters.map(({ data, label }) => (
                      <CompactEncounter
                        key={label}
                        data={data}
                        label={label}
                        heroMappings={heroMappings}
                        onOpen={() =>
                          onOpenBoss(
                            bossPanelId(group.bossType, group.raritySet)
                          )
                        }
                      />
                    ))}
                  </div>
                </AtlasBossPanel>
              )
            })}
          </div>
        </DataErrorBoundary>
      </AtlasResults>
    </div>
  )
}
