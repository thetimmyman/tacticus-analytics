'use client'

import { Button, Stat } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import type { RosterInputEntry } from '@/app/lib/meta/roster-input'
import type {
  HeroRequirement,
  StrengthThresholds
} from '@/app/lib/meta/roster-strength'
import type {
  TeamFloorResponse,
  TeamFloorUnit
} from '../hooks/useMetaAtlasTeamFloor'
import type { UpgradeStep } from '../types'
import { normalizeHeroKey, type HeroMapping } from '../utils/hero-mapping'
import {
  resolveRankLabel,
  resolveRosterStars,
  type SourceMode,
  type TeamUnitInfo
} from './personal-potential-model'
import { UpgradePathMetro } from './UpgradePathMetro'

type FloorUnitLookupEntry = {
  min_rank_name: string | null
  min_rank_index: number | null
  min_stars: number | null
}

type PersonalPotentialUpgradeSectionProps = {
  resolvedDeltaLabel: string | null
  resolvedDeltaTone: string
  resolvedCurrentDamage: number | null
  resolvedTargetDamage: number | null
  resolvedSourceMode: SourceMode
  pathBaseTeam: string | null | undefined
  resolvedTargetTeam: string | null | undefined
  pathBaseDamage: number | null | undefined
  upgradePath: UpgradeStep[]
  rosterDefaultIndex: number | null
  activeBadgeLabel: string
  heroMappings: Map<string, HeroMapping>
  rosterEntries: RosterInputEntry[]
  strengthThresholds: StrengthThresholds
  heroOverrides: Map<string, HeroRequirement> | null
  overrideMetaTeam: string | null
  showTeamFloor: boolean
  teamFloorQuery: {
    isLoading: boolean
    isFetching: boolean
    isError: boolean
    refetch: () => unknown
  }
  teamFloor: TeamFloorResponse | undefined
  teamFloorUnits: TeamFloorUnit[]
  targetTeamUnits: TeamUnitInfo[]
  floorUnitLookup: Map<string, FloorUnitLookupEntry>
  findRosterEntry: (unit: TeamUnitInfo) => RosterInputEntry | null
}

export function PersonalPotentialUpgradeSection({
  resolvedDeltaLabel,
  resolvedDeltaTone,
  resolvedCurrentDamage,
  resolvedTargetDamage,
  resolvedSourceMode,
  pathBaseTeam,
  resolvedTargetTeam,
  pathBaseDamage,
  upgradePath,
  rosterDefaultIndex,
  activeBadgeLabel,
  heroMappings,
  rosterEntries,
  strengthThresholds,
  heroOverrides,
  overrideMetaTeam,
  showTeamFloor,
  teamFloorQuery,
  teamFloor,
  teamFloorUnits,
  targetTeamUnits,
  floorUnitLookup,
  findRosterEntry
}: PersonalPotentialUpgradeSectionProps) {
  return (
    <>
      <div className="grid min-w-0 grid-cols-3 gap-1 rounded-lg bg-(--hover-bg) p-2 sm:p-3">
        <Stat
          label={
            resolvedSourceMode === 'history' ? 'Your usual' : 'Your roster'
          }
          value={
            resolvedCurrentDamage != null
              ? formatNumber(resolvedCurrentDamage)
              : '—'
          }
        />
        <Stat
          label="Target"
          value={
            resolvedTargetDamage != null
              ? formatNumber(resolvedTargetDamage)
              : '—'
          }
        />
        <Stat
          label="Change"
          value={
            <span className={resolvedDeltaTone}>
              {resolvedDeltaLabel ?? '—'}
            </span>
          }
          align="end"
        />
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-secondary-wh40k">
        <h3 className="text-sm font-semibold text-primary-wh40k">
          Upgrade path
        </h3>
        {upgradePath.length > 0 ? (
          <span>Select a step to see its lineup and swaps.</span>
        ) : (
          <span>
            {pathBaseTeam === resolvedTargetTeam
              ? 'Your lineup matches the target.'
              : 'No intermediate swaps were recorded.'}
          </span>
        )}
      </div>
      <UpgradePathMetro
        currentLabel={
          resolvedSourceMode === 'history' ? 'Recorded team' : 'Roster start'
        }
        currentTeam={pathBaseTeam}
        targetTeam={resolvedTargetTeam}
        currentDamage={pathBaseDamage}
        targetDamage={resolvedTargetDamage}
        steps={upgradePath}
        defaultActiveIndex={
          resolvedSourceMode === 'roster' ? (rosterDefaultIndex ?? 0) : 0
        }
        activeBadgeLabel={
          resolvedSourceMode === 'roster' ? activeBadgeLabel : null
        }
        heroMappings={heroMappings}
        rosterEntries={rosterEntries}
        strengthThresholds={strengthThresholds}
        heroOverrides={heroOverrides ?? undefined}
        overrideMetaTeam={overrideMetaTeam}
      />
      {showTeamFloor && (
        <section aria-label="Ranks and stars" className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
            <h3 className="font-semibold">Observed ranks and stars</h3>
            {teamFloor && teamFloorUnits.length > 0 && (
              <span className="text-xs text-secondary-wh40k">
                {teamFloor.sample_hits}{' '}
                {teamFloor.sample_hits === 1 ? 'attack' : 'attacks'} ·{' '}
                {teamFloor.sample_players}{' '}
                {teamFloor.sample_players === 1 ? 'player' : 'players'}
              </span>
            )}
          </div>
          {teamFloorQuery.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              {teamFloor
                ? 'Couldn’t refresh the sample. Showing earlier results.'
                : 'The rank sample couldn’t load.'}
              <Button
                variant="outline"
                className="min-h-11 text-sm"
                onClick={() => void teamFloorQuery.refetch()}
                disabled={teamFloorQuery.isFetching}
              >
                {teamFloorQuery.isFetching ? 'Retrying…' : 'Retry sample'}
              </Button>
            </div>
          )}
          {teamFloorQuery.isLoading ? (
            <p role="status" className="text-sm text-secondary-wh40k">
              Loading observed ranks…
            </p>
          ) : teamFloorUnits.length === 0 ? (
            !teamFloorQuery.isError && (
              <p className="text-sm text-secondary-wh40k">
                No rank sample for this lineup.
              </p>
            )
          ) : (
            <>
              <p className="max-w-prose text-xs leading-relaxed text-secondary-wh40k">
                These are the lowest ranks and stars observed in rosters of
                players in the top tenth of hits with this lineup. Each value
                can come from a different player. Meeting both doesn’t guarantee
                the same result.
              </p>
              <ul className="grid min-w-0 gap-2 md:grid-cols-2 2xl:grid-cols-3">
                {targetTeamUnits.map((unit) => {
                  const floorEntry = floorUnitLookup.get(
                    normalizeHeroKey(unit.unitId)
                  )
                  const rosterEntry = findRosterEntry(unit)
                  const rosterRank =
                    rosterEntry &&
                    typeof rosterEntry !== 'string' &&
                    typeof rosterEntry.rank === 'number'
                      ? rosterEntry.rank
                      : null
                  const rosterStars = resolveRosterStars(rosterEntry)
                  const minRankIndex = floorEntry?.min_rank_index ?? null
                  const minStars = floorEntry?.min_stars ?? null
                  const minRankLabel =
                    floorEntry?.min_rank_name ?? resolveRankLabel(minRankIndex)
                  const rosterRankLabel = resolveRankLabel(rosterRank)
                  const hasRosterEntry = Boolean(rosterEntry)
                  const hasFloorEntry = Boolean(floorEntry)
                  const hasMinData = minRankIndex != null || minStars != null

                  const rankKnown = minRankIndex == null || rosterRank != null
                  const starsKnown = minStars == null || rosterStars != null
                  const rankOk =
                    minRankIndex == null ||
                    (rosterRank != null && rosterRank >= minRankIndex)
                  const starsOk =
                    minStars == null ||
                    (rosterStars != null && rosterStars >= minStars)
                  const status =
                    !hasFloorEntry || !hasMinData
                      ? 'unknown'
                      : !hasRosterEntry
                        ? 'missing'
                        : rankKnown && starsKnown
                          ? rankOk && starsOk
                            ? 'ready'
                            : 'invest'
                          : 'unknown'
                  const statusLabel =
                    status === 'ready'
                      ? 'Meets sample'
                      : status === 'invest'
                        ? 'Below sample'
                        : status === 'missing'
                          ? 'Not owned'
                          : 'Unknown'
                  const statusTone =
                    status === 'ready'
                      ? 'text-(--success)'
                      : status === 'invest'
                        ? 'text-(--danger)'
                        : 'text-secondary-wh40k'
                  return (
                    <li
                      key={unit.unitId}
                      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-lg border border-(--card-border) p-2"
                    >
                      {unit.iconUrl ? (
                        <img
                          src={unit.iconUrl}
                          alt=""
                          loading="lazy"
                          className="size-10 rounded-md object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="grid size-10 place-items-center rounded-md bg-(--hover-bg) text-sm font-semibold"
                        >
                          {unit.displayName.slice(0, 2)}
                        </span>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                          <strong className="min-w-0 text-sm wrap-anywhere">
                            {unit.displayName}
                          </strong>
                          <span className={'text-xs font-medium ' + statusTone}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-xs text-secondary-wh40k">
                          Lowest · {minRankLabel ?? 'Rank unknown'} ·{' '}
                          {minStars == null
                            ? 'Stars unknown'
                            : minStars === 1
                              ? '1 star'
                              : minStars + ' stars'}
                        </p>
                        {hasRosterEntry && (
                          <p className="text-xs">
                            Yours · {rosterRankLabel ?? 'Rank unknown'} ·{' '}
                            {rosterStars == null
                              ? 'Stars unknown'
                              : rosterStars === 1
                                ? '1 star'
                                : rosterStars + ' stars'}
                          </p>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  )
}
