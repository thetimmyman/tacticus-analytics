'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { Key } from 'lucide-react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import { TeamComparisonView, parseTeamComposition } from './TeamComparisonView'
import { useMetaAtlasTeamFloor } from '../hooks/useMetaAtlasTeamFloor'
import { usePlaybookStrengthOverrides } from '../hooks/usePlaybookStrengthOverrides'
import { getStrengthOverrideKey } from '../hooks/usePlaybookStrengthOverridesBatch'
import {
  evaluateStrengthState,
  getStrengthThresholdsForRaritySet,
  type StrengthState
} from '@/app/lib/meta/roster-strength'
import { normalizeHeroKey, resolveHeroMapping } from '../utils/hero-mapping'
import {
  buildRosterEntryIndex,
  parseTeamUnits,
  rankMetaTeamProgressions,
  resolveDefaultMetaTeamKey,
  planComparison,
  selectMetaTeamProgression,
  type PersonalPotentialContentProps,
  type SourceMode,
  type TeamUnitInfo
} from './personal-potential-model'
import { PersonalPotentialMetaTeamSelect } from './PersonalPotentialMetaTeamSelect'
import { PersonalPotentialUpgradeSection } from './PersonalPotentialUpgradeSection'

export function PersonalPotentialContent({
  data,
  heroMappings,
  rosterEntries,
  hasBattleHistory,
  hasRoster,
  strengthOverridesLookup
}: PersonalPotentialContentProps) {
  const hasHistoryData =
    hasBattleHistory && Boolean(data?.current_team || data?.current_team_info)
  const metaTeamProgressions = useMemo(
    () => data.meta_team_progressions ?? [],
    [data.meta_team_progressions]
  )
  const hasMetaTeamBuildable = metaTeamProgressions.some(
    (entry) => entry.is_buildable
  )
  const hasRosterData = Boolean(
    data?.best_buildable_team ||
    data?.best_buildable_info ||
    hasMetaTeamBuildable
  )
  const defaultSourceMode: SourceMode = hasHistoryData ? 'history' : 'roster'
  const [sourceMode, setSourceMode] = useState<SourceMode>(defaultSourceMode)
  const [hasUserSelected, setHasUserSelected] = useState(false)
  const resolvedSourceMode = hasUserSelected
    ? sourceMode === 'history' && !hasHistoryData
      ? defaultSourceMode
      : sourceMode
    : defaultSourceMode
  const defaultMetaTeamKey = useMemo(() => {
    return resolveDefaultMetaTeamKey(data, metaTeamProgressions)
  }, [data, metaTeamProgressions])
  const [selectedMetaTeamKey, setSelectedMetaTeamKey] = useState<string | null>(
    defaultMetaTeamKey
  )
  const [hasMetaTeamSelected, setHasMetaTeamSelected] = useState(false)
  const resolvedMetaTeamKey = hasMetaTeamSelected
    ? selectedMetaTeamKey
    : defaultMetaTeamKey
  const metaTeamRankings = useMemo(() => {
    return rankMetaTeamProgressions(metaTeamProgressions)
  }, [metaTeamProgressions])
  const selectedMetaTeam = useMemo(() => {
    return selectMetaTeamProgression(metaTeamProgressions, resolvedMetaTeamKey)
  }, [metaTeamProgressions, resolvedMetaTeamKey])
  const deployableIsSuitable = data.best_buildable_is_suitable === true
  const deployableStatusKnown = data.best_buildable_is_suitable != null
  const historyEqualsRoster = data.history_equals_roster === true
  const {
    rosterProgression,
    rosterBestTeamInfo,
    rosterLowestTeamInfo,
    currentTeamInfo,
    currentTeam,
    upgradePath,
    resolvedCurrentDamage,
    showBetterBuildableHint,
    resolvedTargetTeam,
    resolvedTargetDamage,
    targetTeamHash,
    overrideMetaTeam,
    resolvedDelta
  } = planComparison(data, resolvedSourceMode, selectedMetaTeam)
  const resolvedDeltaLabel =
    resolvedDelta != null
      ? `${resolvedDelta > 0 ? '+' : resolvedDelta < 0 ? '-' : ''}${formatNumber(Math.abs(resolvedDelta))}`
      : null
  const resolvedDeltaTone =
    resolvedDelta == null
      ? 'text-primary-wh40k'
      : resolvedDelta > 0
        ? 'text-(--success)'
        : resolvedDelta < 0
          ? 'text-(--danger)'
          : 'text-primary-wh40k'

  const yourTeamHeroes = parseTeamComposition(currentTeam, heroMappings)
  const targetTeamHeroes = parseTeamComposition(
    resolvedTargetTeam,
    heroMappings
  )
  const floorSeason = data.recommendations[0]?.season ?? null
  const teamFloorQuery = useMetaAtlasTeamFloor({
    teamHash: targetTeamHash,
    bossType: data.boss_type,
    encounterIndex: data.encounter_index,
    raritySet: data.rarity_set,
    season: floorSeason,
    enabled:
      hasRoster &&
      (!rosterProgression || rosterProgression.is_buildable) &&
      Boolean(targetTeamHash && floorSeason)
  })
  const strengthThresholds = useMemo(
    () => getStrengthThresholdsForRaritySet(data.rarity_set ?? null),
    [data.rarity_set]
  )

  // Prefer prefetched batch data; fall back to an individual query.
  const lookupKey = getStrengthOverrideKey(
    data.boss_type,
    data.boss_name,
    overrideMetaTeam
  )
  const prefetchedOverride = lookupKey
    ? (strengthOverridesLookup?.get(lookupKey) ?? null)
    : null
  const useBatchData = Boolean(
    lookupKey && strengthOverridesLookup?.has(lookupKey)
  )

  const playbookOverrideQuery = usePlaybookStrengthOverrides({
    bossType: data.boss_type,
    bossName: data.boss_name,
    metaTeam: overrideMetaTeam,
    enabled: hasRoster && Boolean(overrideMetaTeam) && !useBatchData
  })

  const heroOverrides = useBatchData
    ? (prefetchedOverride?.heroes ?? null)
    : (playbookOverrideQuery.data?.heroes ?? null)
  const hasHeroOverrides = Boolean(heroOverrides && heroOverrides.size > 0)

  const rosterIndex = useMemo(
    () => buildRosterEntryIndex(rosterEntries),
    [rosterEntries]
  )

  const targetTeamUnits = useMemo(
    () => parseTeamUnits(resolvedTargetTeam || currentTeam, heroMappings),
    [resolvedTargetTeam, currentTeam, heroMappings]
  )

  const rosterDefaultIndex = useMemo(() => {
    if (!rosterProgression || !rosterLowestTeamInfo) return null
    const baseline = rosterLowestTeamInfo.composition
    const steps = rosterProgression.upgrade_path || []
    const sequence = [
      baseline,
      ...steps.map((step) => step.to_team).filter(Boolean)
    ]
    const target = rosterBestTeamInfo?.composition
    if (target) {
      const normalizedTarget = target.trim().toLowerCase()
      const matchIndex = sequence.findIndex(
        (team) => team.trim().toLowerCase() === normalizedTarget
      )
      if (matchIndex >= 0) return matchIndex
    }
    const targetDamage = rosterBestTeamInfo?.damage_p90
    if (typeof targetDamage === 'number') {
      const damageSequence = [
        rosterLowestTeamInfo.damage_p90,
        ...steps.map((step) => step.new_damage_p90 ?? null)
      ]
      let bestIndex = 0
      let bestDelta = Number.POSITIVE_INFINITY
      damageSequence.forEach((damage, index) => {
        if (typeof damage !== 'number') return
        const delta = Math.abs(damage - targetDamage)
        if (delta < bestDelta) {
          bestDelta = delta
          bestIndex = index
        }
      })
      return bestIndex
    }
    return 0
  }, [rosterProgression, rosterLowestTeamInfo, rosterBestTeamInfo])

  const floorUnitLookup = useMemo(() => {
    const lookup = new Map<
      string,
      {
        min_rank_name: string | null
        min_rank_index: number | null
        min_stars: number | null
      }
    >()
    const units = teamFloorQuery.data?.units || []
    units.forEach((unit) => {
      const mapping = resolveHeroMapping(unit.unit_id, heroMappings)
      const keys = [unit.unit_id, mapping?.display_name]
        .filter(
          (value): value is string =>
            typeof value === 'string' && value.trim().length > 0
        )
        .map((value) => normalizeHeroKey(value))
        .filter(Boolean)
      if (keys.length === 0) return
      const entry = {
        min_rank_name: unit.min_rank_name ?? null,
        min_rank_index:
          typeof unit.min_rank_index === 'number' ? unit.min_rank_index : null,
        min_stars: typeof unit.min_stars === 'number' ? unit.min_stars : null
      }
      keys.forEach((key) => lookup.set(key, entry))
    })
    return lookup
  }, [teamFloorQuery.data?.units, heroMappings])

  const findRosterEntry = useCallback(
    (unit: TeamUnitInfo) => {
      const keys = [unit.unitId, unit.displayName]
        .map((value) => normalizeHeroKey(value))
        .filter(Boolean)
      for (const key of keys) {
        const entry = rosterIndex.get(key)
        if (entry) return entry
      }
      return null
    },
    [rosterIndex]
  )

  const teamStrengthUnits = useMemo(() => {
    if (!hasRoster || !currentTeam) return []
    if (strengthThresholds.source === 'none' && !hasHeroOverrides) return []
    const units = parseTeamUnits(currentTeam, heroMappings)
    return units.map((unit) => {
      const rosterEntry = findRosterEntry(unit)
      if (!rosterEntry) {
        return { unit, state: 'Locked' as StrengthState, needsInvestment: true }
      }
      const rawEntry =
        typeof rosterEntry === 'string' ? { name: rosterEntry } : rosterEntry
      const candidates = [unit.unitId, unit.displayName]
      let heroOverride = null
      if (hasHeroOverrides && heroOverrides) {
        for (const value of candidates) {
          if (!value) continue
          const key = normalizeHeroKey(value)
          if (!key) continue
          heroOverride = heroOverrides.get(key) ?? null
          if (heroOverride) break
        }
      }
      const state =
        evaluateStrengthState(rawEntry, strengthThresholds, heroOverride) ??
        'Invalid'
      const needsInvestment =
        state === 'Weak' || state === 'Invalid' || state === 'Locked'
      return { unit, state, needsInvestment }
    })
  }, [
    currentTeam,
    findRosterEntry,
    hasHeroOverrides,
    hasRoster,
    heroMappings,
    heroOverrides,
    strengthThresholds
  ])

  const teamFloor = teamFloorQuery.data
  const teamFloorUnits = teamFloor?.units ?? []
  const showTeamFloor =
    hasRoster &&
    targetTeamUnits.length > 0 &&
    (teamFloorQuery.isLoading || teamFloorQuery.isError || Boolean(teamFloor))
  const strengthNeedsCount = teamStrengthUnits.filter(
    (unit) => unit.needsInvestment
  ).length
  const showStrengthOverview = hasRoster && teamStrengthUnits.length > 0
  const resolvedDeployableIsSuitable =
    resolvedSourceMode === 'roster' && rosterProgression
      ? showStrengthOverview
        ? strengthNeedsCount === 0
        : false
      : deployableStatusKnown
        ? deployableIsSuitable
        : showStrengthOverview
          ? strengthNeedsCount === 0
          : false
  const pathBaseTeam =
    resolvedSourceMode === 'history'
      ? currentTeam
      : (rosterLowestTeamInfo?.composition ?? currentTeam)
  const pathBaseDamage =
    resolvedSourceMode === 'history'
      ? resolvedCurrentDamage
      : (rosterLowestTeamInfo?.damage_p90 ?? resolvedCurrentDamage)
  const activeBadgeLabel =
    resolvedSourceMode === 'history'
      ? 'Current Team'
      : resolvedDeployableIsSuitable
        ? 'Best Buildable'
        : 'Best Available'
  const showToggle = hasRoster

  const historyUnavailable = resolvedSourceMode === 'history' && !hasHistoryData
  const needsApiKey = !hasRoster
  const blockRosterView = resolvedSourceMode === 'roster' && !hasRoster
  const selectedMetaBuildable =
    resolvedSourceMode === 'roster'
      ? (selectedMetaTeam?.is_buildable ?? hasRosterData)
      : hasRosterData
  const rosterUnavailable =
    resolvedSourceMode === 'roster' && hasRoster && !selectedMetaBuildable

  const showUpgradeLine =
    !historyUnavailable &&
    !rosterUnavailable &&
    !blockRosterView &&
    Boolean(
      upgradePath.length > 0 ||
      data.target_team ||
      data.target_team_info ||
      pathBaseTeam ||
      currentTeamInfo
    )
  const showTeamComparison = !showUpgradeLine && !blockRosterView

  return (
    <div className="space-y-3">
      {showToggle && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {hasHistoryData ? (
            <SegmentedToggle<SourceMode>
              label="Starting lineup"
              options={[
                { value: 'history', label: 'Battle history' },
                { value: 'roster', label: 'My roster' }
              ]}
              value={resolvedSourceMode}
              onChange={(value) => {
                setSourceMode(value)
                setHasUserSelected(true)
              }}
              className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:flex-1 [&>button]:whitespace-nowrap sm:[&>button]:flex-auto"
            />
          ) : (
            <p className="text-sm text-secondary-wh40k">
              Using your roster. No matching team in this season’s battle
              history.
            </p>
          )}
          {historyEqualsRoster && hasHistoryData && (
            <p className="text-xs text-secondary-wh40k">
              Your most-used team matches your best roster lineup.
            </p>
          )}
        </div>
      )}
      {resolvedSourceMode === 'roster' && selectedMetaTeam && (
        <PersonalPotentialMetaTeamSelect
          selected={selectedMetaTeam}
          teams={metaTeamProgressions}
          rankings={metaTeamRankings}
          onSelect={(value) => {
            setSelectedMetaTeamKey(value)
            setHasMetaTeamSelected(true)
          }}
        />
      )}
      {showBetterBuildableHint && (
        <p className="rounded-lg bg-(--hover-bg) px-3 py-2 text-sm">
          <strong>
            {resolvedDeployableIsSuitable
              ? 'A stronger roster lineup'
              : 'A higher-damage lineup'}
          </strong>{' '}
          reached{' '}
          {formatNumber(
            data.best_buildable_info!.damage_p90 -
              data.current_team_info!.damage_p90
          )}{' '}
          more P90 damage.{' '}
          {resolvedDeployableIsSuitable
            ? 'Open My roster to compare.'
            : 'Some units may need upgrades. Check My roster to compare.'}
        </p>
      )}

      {showStrengthOverview &&
        !resolvedDeployableIsSuitable &&
        resolvedSourceMode === 'roster' && (
          <div className="rounded-lg border border-(--card-border) bg-(--hover-bg) p-2 text-sm text-primary-wh40k">
            Some units are missing rank or ability data or fall below the
            suggested levels. Check the highlighted units before you commit.
          </div>
        )}

      {historyUnavailable && (
        <div className="p-3 rounded-lg bg-card/70 border border-(--card-border) text-xs text-primary-wh40k">
          No battle history team found for this boss/rarity. Switch to{' '}
          <strong>My Roster</strong> to see deployable paths.
        </div>
      )}

      {needsApiKey && (
        <div className="rounded-xl border-2 border-dashed border-(--card-border) bg-amber-500/5 p-4">
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center mb-2">
              <Key className="size-5 text-primary-wh40k" />
            </div>
            <h3 className="text-sm font-semibold text-primary-wh40k mb-1">
              Connect Your Roster
            </h3>
            <p className="text-xs text-secondary-wh40k max-w-sm mb-3">
              Add your Player API key to load your roster and compute the best
              team you can field.
            </p>
            <Link
              href="/profile#api-key"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg)"
            >
              <Key className="w-3.5 h-3.5" />
              Check API key
            </Link>
          </div>
        </div>
      )}

      {rosterUnavailable && (
        <p className="rounded-lg bg-(--hover-bg) p-2 text-sm">
          {selectedMetaTeam && !selectedMetaTeam.is_buildable ? (
            <>
              You’re missing units for{' '}
              <strong>{selectedMetaTeam.meta_team || 'this team'}</strong>.
              Choose another category or check the target lineup below.
            </>
          ) : (
            <>
              There’s no complete lineup from your roster for this fight.
              {hasHistoryData ? ' Try Battle history.' : ''}
            </>
          )}
        </p>
      )}

      {showUpgradeLine && (
        <PersonalPotentialUpgradeSection
          key={[
            resolvedSourceMode,
            targetTeamHash,
            overrideMetaTeam,
            pathBaseTeam
          ].join(':')}
          resolvedDeltaLabel={resolvedDeltaLabel}
          resolvedDeltaTone={resolvedDeltaTone}
          resolvedCurrentDamage={resolvedCurrentDamage}
          resolvedTargetDamage={resolvedTargetDamage}
          resolvedSourceMode={resolvedSourceMode}
          pathBaseTeam={pathBaseTeam}
          resolvedTargetTeam={resolvedTargetTeam}
          pathBaseDamage={pathBaseDamage}
          upgradePath={upgradePath}
          rosterDefaultIndex={rosterDefaultIndex}
          activeBadgeLabel={activeBadgeLabel}
          heroMappings={heroMappings}
          rosterEntries={rosterEntries}
          strengthThresholds={strengthThresholds}
          heroOverrides={heroOverrides}
          overrideMetaTeam={overrideMetaTeam}
          showTeamFloor={showTeamFloor}
          teamFloorQuery={teamFloorQuery}
          teamFloor={teamFloor}
          teamFloorUnits={teamFloorUnits}
          targetTeamUnits={targetTeamUnits}
          floorUnitLookup={floorUnitLookup}
          findRosterEntry={findRosterEntry}
        />
      )}

      {showTeamComparison && (
        <TeamComparisonView
          yourTeam={{
            heroes: yourTeamHeroes,
            damage: resolvedCurrentDamage,
            label:
              resolvedSourceMode === 'history'
                ? 'Your Current Team'
                : resolvedDeployableIsSuitable
                  ? 'Best Deployable Team'
                  : 'Best Available Team'
          }}
          globalTeam={{
            heroes: targetTeamHeroes,
            damage: resolvedTargetDamage,
            label: 'Meta Target'
          }}
          heroMappings={heroMappings}
        />
      )}
    </div>
  )
}
