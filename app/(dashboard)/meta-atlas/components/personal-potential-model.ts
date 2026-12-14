import type { RosterInputEntry } from '@/app/lib/meta/roster-input'
import { resolveRankName } from '@/app/lib/tacticus/ranks'
import type { StrengthOverridesLookup } from '../hooks/usePlaybookStrengthOverridesBatch'
import type { BossData, MetaTeamProgression } from '../types'
import {
  normalizeHeroKey,
  resolveHeroMapping,
  type HeroMapping
} from '../utils/hero-mapping'

export type PersonalPotentialViewProps = {
  data: BossData | null
  loading: boolean
  heroMappings: Map<string, HeroMapping>
  rosterEntries: RosterInputEntry[]
  hasBattleHistory: boolean
  hasRoster: boolean
  strengthOverridesLookup?: StrengthOverridesLookup
}

export type PersonalPotentialContentProps = Omit<
  PersonalPotentialViewProps,
  'data' | 'loading'
> & {
  data: BossData
  strengthOverridesLookup?: StrengthOverridesLookup
}

export type SourceMode = 'history' | 'roster'

export type TeamUnitInfo = {
  unitId: string
  displayName: string
  iconUrl: string | null
  isMow: boolean
}

export const resolveRankLabel = resolveRankName

export const resolveStarTierFromProgressionIndex = (
  progressionIndex: number
): number => {
  if (progressionIndex >= 16) return 6
  if (progressionIndex >= 12) return 5
  if (progressionIndex >= 9) return 4
  if (progressionIndex >= 6) return 3
  if (progressionIndex >= 3) return 2
  return 1
}

export const META_TEAM_CUSTOM_KEY = '__custom__'

export const resolveMetaTeamKey = (value: string | null) =>
  value ?? META_TEAM_CUSTOM_KEY

export function resolveDefaultMetaTeamKey(
  data: BossData,
  progressions: MetaTeamProgression[]
) {
  if (progressions.length === 0) return null
  const preferred =
    data.best_buildable_info?.meta_team ??
    data.target_team_info?.meta_team ??
    data.recommendations[0]?.meta_team ??
    progressions[0]?.meta_team ??
    null
  const preferredKey = resolveMetaTeamKey(preferred)
  return progressions.some(
    (entry) => resolveMetaTeamKey(entry.meta_team) === preferredKey
  )
    ? preferredKey
    : resolveMetaTeamKey(progressions[0]?.meta_team ?? null)
}

export function rankMetaTeamProgressions(progressions: MetaTeamProgression[]) {
  const ranked = [...progressions].sort((a, b) => {
    const damageDelta =
      (b.target_team?.damage_p90 ?? 0) - (a.target_team?.damage_p90 ?? 0)
    return damageDelta || (a.meta_team || '').localeCompare(b.meta_team || '')
  })
  return new Map(
    ranked.map((entry, index) => [
      resolveMetaTeamKey(entry.meta_team),
      index + 1
    ])
  )
}

export function selectMetaTeamProgression(
  progressions: MetaTeamProgression[],
  selectedKey: string | null
) {
  if (progressions.length === 0) return null
  const key = selectedKey ?? resolveMetaTeamKey(null)
  return (
    progressions.find((entry) => resolveMetaTeamKey(entry.meta_team) === key) ??
    progressions[0]
  )
}

export function buildRosterEntryIndex(entries: RosterInputEntry[]) {
  const index = new Map<string, RosterInputEntry>()
  entries.forEach((entry) => {
    const record = typeof entry === 'string' ? { name: entry } : entry
    ;[record.id, record.engineId, record.name]
      .filter(
        (value): value is string =>
          typeof value === 'string' && value.trim().length > 0
      )
      .forEach((token) => {
        const key = normalizeHeroKey(token)
        if (key) index.set(key, entry)
      })
  })
  return index
}

export function resolvePotentialDelta(
  currentDamage: number | null,
  targetDamage: number | null,
  fallbackIncrease: number
) {
  if (currentDamage != null && targetDamage != null) {
    return Math.round(targetDamage - currentDamage)
  }
  return fallbackIncrease ? Math.round(fallbackIncrease) : null
}

// Deliberately diverges from upgrade-path-metro-model.ts's parseTeamUnits; do not dedupe.
export const parseTeamUnits = (
  composition: string | null | undefined,
  heroMappings: Map<string, HeroMapping>
): TeamUnitInfo[] => {
  if (!composition) return []
  const parts = composition.split(' + ')
  const heroPart = parts[0] || ''
  const mowPart = parts[1]?.trim() || null

  const heroNames = heroPart
    .split(',')
    .map((hero) => hero.trim())
    .filter(Boolean)

  const buildUnit = (name: string, isMow: boolean): TeamUnitInfo => {
    const mapping = resolveHeroMapping(name, heroMappings)
    const displayName = mapping?.display_name || name
    const unitId = mapping?.unit_id || name
    return {
      unitId,
      displayName,
      iconUrl: mapping?.web_icon_url || null,
      isMow
    }
  }

  const units = heroNames.map((name) => buildUnit(name, false))
  if (mowPart) {
    units.push(buildUnit(mowPart, true))
  }
  return units
}

export const resolveRankBadgeClass = (rank: number | null) => {
  if (!rank || rank <= 0) {
    return 'border-(--card-border) bg-card/60 text-primary-wh40k'
  }
  if (rank === 1) {
    return 'border-amber-400/60 bg-amber-500/15 text-amber-200'
  }
  if (rank === 2) {
    return 'border-slate-300/60 bg-slate-400/15 text-primary-wh40k'
  }
  if (rank === 3) {
    return 'border-orange-400/60 bg-orange-500/15 text-orange-200'
  }
  return 'border-(--card-border) bg-card/60 text-primary-wh40k'
}

export const resolveRosterStars = (entry: RosterInputEntry | null) => {
  if (!entry || typeof entry === 'string') return null
  if (typeof entry.stars === 'number' && Number.isFinite(entry.stars))
    return entry.stars
  if (
    typeof entry.progressionIndex === 'number' &&
    Number.isFinite(entry.progressionIndex)
  ) {
    return resolveStarTierFromProgressionIndex(entry.progressionIndex)
  }
  return null
}

/** Resolve the lineup and the observed value together. A different category cannot fill a missing sample. */
export function planComparison(
  data: BossData,
  mode: SourceMode,
  selected: MetaTeamProgression | null | undefined
) {
  const roster = mode === 'roster'
  const rosterProgression = roster ? selected : null
  const rosterBestTeamInfo = rosterProgression
    ? rosterProgression.best_buildable_team
    : (data.best_buildable_info ?? null)
  const rosterLowestTeamInfo =
    rosterProgression?.lowest_buildable_team ?? rosterBestTeamInfo
  const currentTeamInfo = roster ? rosterBestTeamInfo : data.current_team_info
  const currentTeam =
    currentTeamInfo?.composition ??
    (roster
      ? rosterProgression
        ? null
        : data.best_buildable_team
      : data.current_team) ??
    null
  const target = rosterProgression
    ? rosterProgression.target_team
    : data.target_team_info
  const targetName =
    target?.composition ?? (rosterProgression ? null : data.target_team)
  const upgradePath = roster
    ? (rosterProgression?.upgrade_path ?? data.upgrade_path_from_roster ?? [])
    : (data.upgrade_path_from_history ?? data.upgrade_path ?? [])
  const find = (team?: string | null) =>
    team
      ? data.recommendations.find(
          (rec) =>
            rec.team_composition.trim().toLowerCase() ===
            team.trim().toLowerCase()
        )
      : undefined
  const currentRec = find(currentTeam)
  const resolvedCurrentDamage =
    currentTeamInfo?.damage_p90 ?? currentRec?.damage_p90 ?? null
  const showBetterBuildableHint =
    !roster &&
    data.history_equals_roster === false &&
    data.best_buildable_info &&
    data.current_team_info &&
    data.best_buildable_info.damage_p90 > data.current_team_info.damage_p90
  const optimal = roster
    ? data.is_optimal_from_roster
    : data.is_optimal_from_history && !showBetterBuildableHint
  const targetRec = targetName
    ? find(targetName)
    : rosterProgression
      ? undefined
      : optimal
        ? currentRec
        : data.recommendations[0]
  const resolvedTargetTeam =
    targetName ||
    targetRec?.team_composition ||
    (!rosterProgression && optimal ? currentTeam : null)
  const resolvedTargetDamage =
    target?.damage_p90 ??
    targetRec?.damage_p90 ??
    (optimal && currentTeam === resolvedTargetTeam
      ? resolvedCurrentDamage
      : null)
  const targetTeamHash =
    target?.id ??
    targetRec?.team_hash ??
    (optimal && currentTeam === resolvedTargetTeam
      ? currentTeamInfo?.id
      : undefined) ??
    null
  const overrideMetaTeam = rosterProgression
    ? rosterProgression.meta_team
    : (target?.meta_team ?? targetRec?.meta_team ?? null)
  const increase = roster
    ? (rosterProgression?.total_damage_increase ??
      data.total_damage_increase_from_roster)
    : (data.total_damage_increase_from_history ?? data.total_damage_increase)
  const resolvedDelta = resolvePotentialDelta(
    resolvedCurrentDamage,
    resolvedTargetDamage,
    increase ?? 0
  )
  return {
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
  }
}
