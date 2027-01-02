import { MIN_CHOICE_TEAMS, progressionChoices } from './choices'
import { progressionScores } from './scores'
import { reachablePaths } from './reachable-paths'
import type { DagBatch } from './batch'
import { loadFights, type Fight } from '../fight-evidence'
import { fightKey } from '../lineup-evidence'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { plannerBatch } from '@/packages/solver-core/src/wasmLoader'
import {
  buildRosterLookup,
  evaluateStrengthState,
  fetchStrengthThresholds
} from '@/app/lib/meta/roster-strength'
import { parseTeamComposition } from '@/app/lib/meta/team-coverage'
import type {
  MetaTeamProgression,
  TeamInfo,
  UpgradeStep
} from '@/app/lib/meta/types'
import type {
  DagEdgeRow,
  DagProgressionError,
  DagProgressionInput,
  DagProgressionResult,
  DagSupabaseClient,
  MetaAtlasTeamRow,
  TeamEntry,
  TeamWithOwnership
} from './types'
import {
  buildHeroScores,
  buildMetaTeamEdges,
  buildSyntheticUpgradePath,
  collectRosterUnits,
  findClosestTeamByOverlap,
  findTopTeam,
  normalizeTeamComposition,
  normalizeUnitName,
  parseTeamHeroes,
  resolveTeamProgressState
} from './team-analysis'
import {
  fetchCurrentTeam,
  logger,
  resolveBossName,
  toRequiredInput
} from './data-access'
import {
  computePathFromTeam,
  type PathComputationContext
} from './path-computation'
import { emptyDagProgressionResult } from './result-builders'

export async function resolveDagProgression(
  supabase: DagSupabaseClient,
  input: DagProgressionInput,
  options: { requireCurrentTeam?: boolean; batch?: DagBatch } = {}
): Promise<DagProgressionResult | DagProgressionError> {
  const requireCurrentTeam = options.requireCurrentTeam ?? false
  const resolvedInput = toRequiredInput(input)
  const hasRosterEntries =
    Array.isArray(resolvedInput.roster) && resolvedInput.roster.length > 0

  if (!resolvedInput.bossType && !resolvedInput.bossUnitId) {
    return { error: 'boss_type or boss_unit_id is required' }
  }

  if (
    requireCurrentTeam &&
    !resolvedInput.currentTeam &&
    !resolvedInput.currentTeamHash
  ) {
    return { error: 'current_team or current_team_hash is required' }
  }

  if (!resolvedInput.currentTeam && !resolvedInput.currentTeamHash) {
    if (!hasRosterEntries) {
      return emptyDagProgressionResult(resolvedInput, {
        message: 'Roster data is required to compute upgrade paths'
      })
    }
    if (
      !resolvedInput.raritySet ||
      !resolvedInput.season ||
      resolvedInput.encounterIndex == null
    ) {
      return {
        error:
          'rarity_set, season, and encounter_index are required when current_team is missing'
      }
    }
  }

  let currentTeamRow: MetaAtlasTeamRow | null = null
  if (resolvedInput.currentTeam || resolvedInput.currentTeamHash) {
    currentTeamRow = await fetchCurrentTeam(supabase, resolvedInput)
  }

  if (
    (resolvedInput.currentTeam || resolvedInput.currentTeamHash) &&
    !currentTeamRow
  ) {
    return emptyDagProgressionResult(resolvedInput, {
      currentTeam: resolvedInput.currentTeam,
      targetTeam: resolvedInput.currentTeam,
      message: 'No team data found for the provided composition'
    })
  }

  const resolvedBossType =
    resolvedInput.bossType || currentTeamRow?.boss_type || null
  const resolvedBossUnitId =
    resolvedInput.bossUnitId || currentTeamRow?.boss_unit_id || null
  const resolvedEncounterIndex =
    resolvedInput.encounterIndex ?? currentTeamRow?.encounter_index ?? null
  const resolvedRaritySet =
    resolvedInput.raritySet || currentTeamRow?.rarity_set || null
  const resolvedSeason = resolvedInput.season || currentTeamRow?.season || null

  if (!resolvedRaritySet || !resolvedSeason) {
    return {
      error: 'rarity_set and season are required to resolve upgrade paths'
    }
  }
  if (resolvedEncounterIndex == null) {
    return { error: 'encounter_index is required to resolve upgrade paths' }
  }
  if (!resolvedBossType) {
    return { error: 'boss_type is required to resolve upgrade paths' }
  }

  const batch =
    options.batch?.client === supabase &&
    options.batch.roster === resolvedInput.roster
      ? options.batch
      : undefined

  let fight: Fight | undefined
  try {
    const fights = batch
      ? await batch.fights(resolvedSeason, resolvedBossType)
      : await loadFights(supabase, resolvedSeason, [resolvedBossType])
    fight = fights.get(
      fightKey(resolvedBossType, resolvedRaritySet, resolvedEncounterIndex)
    )
  } catch (error) {
    logger.error({ error }, 'Meta atlas team lookup failed')
    return { error: 'Failed to load team data' }
  }

  // Best lineup first, so equal damage keeps the ranking order.
  const teamLookup = new Map<string, TeamEntry>()
  for (const lineup of fight?.lineups ?? []) {
    if (!lineup.team_composition) continue
    teamLookup.set(lineup.team_hash, {
      team_hash: lineup.team_hash,
      composition: lineup.team_composition,
      metaTeam: lineup.meta_team,
      damage: lineup.planning_damage,
      standing: lineup.evidence.standing
    })
  }
  const rankedCurrent =
    currentTeamRow && teamLookup.get(currentTeamRow.team_hash)
  if (currentTeamRow && rankedCurrent)
    currentTeamRow = { ...currentTeamRow, damage: rankedCurrent.damage }

  if (currentTeamRow && !teamLookup.has(currentTeamRow.team_hash)) {
    teamLookup.set(currentTeamRow.team_hash, {
      team_hash: currentTeamRow.team_hash,
      composition:
        currentTeamRow.team_composition ||
        normalizeTeamComposition(resolvedInput.currentTeam || ''),
      metaTeam: currentTeamRow.meta_team ?? null,
      damage: Number(currentTeamRow.damage ?? 0)
    })
  }

  const teamEntries: TeamEntry[] = []
  const choiceUnits: string[][] = []
  const heroCounts: number[] = []
  const compositionLookup = new Map<string, TeamEntry>()
  const knownMows = new Set<string>()
  for (const [hash, team] of teamLookup) {
    const entry: TeamEntry = {
      team_hash: hash,
      composition: team.composition,
      metaTeam: team.metaTeam,
      damage: team.damage,
      standing: team.standing
    }
    teamEntries.push(entry)
    const normalized = normalizeTeamComposition(team.composition)
    if (!compositionLookup.has(normalized)) {
      compositionLookup.set(normalized, entry)
    }
    const parsed = parseTeamComposition(team.composition)
    if (hasRosterEntries && teamLookup.size >= MIN_CHOICE_TEAMS) {
      choiceUnits.push(parsed.units)
      heroCounts.push(parsed.heroes.length)
    }
    if (parsed.mow) {
      const normalizedMow = normalizeUnitName(parsed.mow)
      if (normalizedMow) {
        knownMows.add(normalizedMow)
      }
    }
  }

  const rosterLookup =
    batch?.rosterLookup() ?? buildRosterLookup(resolvedInput.roster)
  const topTeam = findTopTeam(teamEntries)

  const shouldScoreStrength =
    rosterLookup.hasEntries && rosterLookup.hasStrengthData
  const resolvedBossName = shouldScoreStrength
    ? await resolveBossName(
        supabase,
        resolvedBossType,
        resolvedEncounterIndex,
        batch?.bossNames
      )
    : null
  const strengthThresholds = shouldScoreStrength
    ? await fetchStrengthThresholds({
        rarityCache: batch?.rarityCache,
        bossName: resolvedBossName,
        bossType: resolvedBossType,
        raritySet: resolvedRaritySet,
        encounterIndex: resolvedEncounterIndex,
        season: resolvedSeason
      })
    : null

  const evaluate = batch
    ? await batch.evaluator(strengthThresholds)
    : evaluateStrengthState
  const metaTeamProgressions: MetaTeamProgression[] = []
  let choices: ReturnType<typeof progressionChoices> = null
  let scores: ReturnType<typeof progressionScores> = null
  if (rosterLookup.hasEntries && choiceUnits.length) {
    await initNodeSolver()
    const find =
      rosterLookup.forTeams?.(choiceUnits, plannerBatch('roster_prefixes')) ??
      rosterLookup.find
    choices = progressionChoices(
      teamEntries,
      choiceUnits,
      find,
      plannerBatch('progression_choices')
    )
    scores = progressionScores(
      teamEntries,
      choiceUnits,
      heroCounts,
      find,
      plannerBatch('progression_scores')
    )
  }
  const heroScores =
    scores?.global ?? buildHeroScores(teamEntries, rosterLookup)
  if (rosterLookup.hasEntries) {
    const metaTeamGroups = new Map<
      string | null,
      { metaTeam: string | null; teams: TeamEntry[] }
    >()
    const toTeamInfo = (team: TeamEntry): TeamInfo => ({
      id: team.team_hash,
      composition: team.composition,
      damage: Math.round(team.damage),
      meta_team: team.metaTeam
    })

    for (const team of teamEntries) {
      const key = team.metaTeam
      if (!metaTeamGroups.has(key)) {
        metaTeamGroups.set(key, { metaTeam: team.metaTeam ?? null, teams: [] })
      }
      metaTeamGroups.get(key)!.teams.push(team)
    }

    const paths =
      choices && scores
        ? reachablePaths(
            teamEntries,
            choiceUnits,
            choices,
            scores,
            plannerBatch('progression_paths')
          )
        : null
    let edgeBatch: Parameters<typeof buildMetaTeamEdges>[1]
    for (const group of metaTeamGroups.values()) {
      const { teams, metaTeam } = group
      if (teams.length === 0) continue

      const selected = choices?.byGroup.get(metaTeam)
      const targetTeam = selected?.target ?? findTopTeam(teams)
      let lowestBuildable: TeamEntry | null = selected?.low ?? null
      let bestBuildable: TeamEntry | null = selected?.high ?? null
      if (!selected) {
        const buildableTeams: TeamEntry[] = []

        for (const team of teams) {
          const units = parseTeamComposition(team.composition).units
          const allOwned =
            units.length > 0 && units.every((unit) => rosterLookup.find(unit))
          if (allOwned) {
            buildableTeams.push(team)
          }
        }

        for (const team of buildableTeams) {
          if (!lowestBuildable || team.damage < lowestBuildable.damage) {
            lowestBuildable = team
          }
          if (!bestBuildable || team.damage > bestBuildable.damage) {
            bestBuildable = team
          }
        }
      }

      let metaPath: UpgradeStep[] = []
      let metaIncrease = 0

      if (lowestBuildable && targetTeam) {
        if (!paths && teams.length > 1 && edgeBatch === undefined) {
          await initNodeSolver()
          edgeBatch = plannerBatch('progression_edges')
        }
        const metaEdgeMap = paths ?? new Map<string, DagEdgeRow>()
        if (!paths) {
          // Both edge builders already select at most one stronger neighbor.
          for (const edge of buildMetaTeamEdges(teams, edgeBatch)) {
            const gain = edge.damage_gain
            if (gain == null || gain < 0) continue
            metaEdgeMap.set(edge.from_team_hash, edge)
          }
        }

        const metaCtx: PathComputationContext = {
          edgeMap: metaEdgeMap,
          teamLookup,
          rosterLookup,
          strengthThresholds,
          evaluate
        }
        const metaResult = computePathFromTeam(
          lowestBuildable.team_hash,
          metaCtx
        )
        metaPath = metaResult.path
        metaIncrease = metaResult.totalIncrease

        if (targetTeam && metaResult.finalHash !== targetTeam.team_hash) {
          const metaCompositionLookup = new Map<string, TeamEntry>()
          for (const team of teams) {
            const normalized = normalizeTeamComposition(team.composition)
            if (!metaCompositionLookup.has(normalized)) {
              metaCompositionLookup.set(normalized, team)
            }
          }
          const fallbackTeam =
            teamLookup.get(metaResult.finalHash) ?? lowestBuildable
          const metaHeroScores =
            scores?.byGroup.get(metaTeam) ??
            buildHeroScores(teams, rosterLookup)
          const synthetic = buildSyntheticUpgradePath({
            baselineComposition: fallbackTeam.composition,
            baselineDamage: fallbackTeam.damage,
            targetTeam,
            heroScores: metaHeroScores,
            rosterLookup,
            compositionLookup: metaCompositionLookup,
            startIndex: metaPath.length
          })
          if (synthetic.path.length > 0) {
            metaPath = metaPath.concat(synthetic.path)
            metaIncrease += synthetic.totalIncrease
          }
        }
      }

      const worstState = lowestBuildable
        ? resolveTeamProgressState(
            lowestBuildable.composition,
            rosterLookup,
            strengthThresholds,
            evaluate
          )
        : 'Locked'

      metaTeamProgressions.push({
        meta_team: metaTeam ?? null,
        target_team: targetTeam ? toTeamInfo(targetTeam) : null,
        lowest_buildable_team: lowestBuildable
          ? toTeamInfo(lowestBuildable)
          : null,
        best_buildable_team: bestBuildable ? toTeamInfo(bestBuildable) : null,
        upgrade_path: metaPath,
        total_damage_increase: Math.round(metaIncrease),
        worst_state: worstState,
        is_buildable: Boolean(lowestBuildable)
      })
    }

    metaTeamProgressions.sort((a, b) => {
      const aDamage = a.target_team?.damage ?? 0
      const bDamage = b.target_team?.damage ?? 0
      if (bDamage !== aDamage) return bDamage - aDamage
      return (a.meta_team || '').localeCompare(b.meta_team || '')
    })
  }

  let bestBuildableTeam: TeamWithOwnership | null = null
  let bestBuildableIsSuitable: boolean | null = null
  let syntheticTargetTeam: TeamEntry | null = null
  const shouldGateBuildable = Boolean(
    strengthThresholds &&
    strengthThresholds.source !== 'none' &&
    rosterLookup.hasStrengthData
  )

  const isUnitBuildable = (unit: string): boolean => {
    const entry = rosterLookup.find(unit)
    if (!entry) return false
    if (!shouldGateBuildable) return true
    const strengthState = evaluate(entry.raw, strengthThresholds)
    return (
      strengthState === 'Suitable' ||
      strengthState === 'Strong' ||
      strengthState === 'Optimal'
    )
  }

  if (rosterLookup.hasEntries) {
    // Ownership determines the winner. Suitability only annotates it.
    let topOwned: TeamEntry | null = choices?.topOwned ?? null
    if (!choices) {
      const ownedTeams = teamEntries.filter((team) =>
        parseTeamHeroes(team.composition).every(
          (hero) => rosterLookup.find(hero) !== null
        )
      )
      // Keep the stable comparator for malformed damage values.
      topOwned = ownedTeams.some((team) => Number.isNaN(team.damage))
        ? (ownedTeams.sort((a, b) => b.damage - a.damage)[0] ?? null)
        : findTopTeam(ownedTeams)
    }
    if (topOwned) {
      const suitable = parseTeamHeroes(topOwned.composition).every(
        isUnitBuildable
      )
      bestBuildableTeam = {
        team_hash: topOwned.team_hash,
        composition: topOwned.composition,
        meta_team: topOwned.metaTeam,
        damage: topOwned.damage,
        all_heroes_owned: true,
        all_heroes_buildable: suitable
      }
      bestBuildableIsSuitable = shouldGateBuildable ? suitable : null
    } else {
      const rosterUnits = collectRosterUnits(resolvedInput.roster, knownMows)
      if (topTeam && rosterUnits.heroMap.size > 0) {
        syntheticTargetTeam = topTeam
        const targetParts = parseTeamComposition(topTeam.composition)
        const selectedHeroes: string[] = []
        const selectedSet = new Set<string>()

        for (const hero of targetParts.heroes) {
          const normalized = normalizeUnitName(hero)
          if (!normalized || !rosterLookup.find(hero)) continue
          selectedHeroes.push(hero)
          selectedSet.add(normalized)
        }

        const scoredHeroes = Array.from(heroScores.entries())
          .filter(([, entry]) => !entry.isMow && rosterLookup.find(entry.name))
          .sort((a, b) => b[1].score - a[1].score)

        for (const [normalized, entry] of scoredHeroes) {
          if (selectedHeroes.length >= 5) break
          if (selectedSet.has(normalized)) continue
          selectedHeroes.push(entry.name)
          selectedSet.add(normalized)
        }

        if (selectedHeroes.length < 5) {
          for (const [normalized, name] of rosterUnits.heroMap) {
            if (selectedHeroes.length >= 5) break
            if (selectedSet.has(normalized)) continue
            selectedHeroes.push(name)
            selectedSet.add(normalized)
          }
        }

        let baselineMow: string | null = null
        if (targetParts.mow) {
          const normalized = normalizeUnitName(targetParts.mow)
          if (normalized && rosterLookup.find(targetParts.mow)) {
            baselineMow = targetParts.mow
          }
        }
        if (!baselineMow && rosterUnits.mowMap.size > 0) {
          const scoredMows = Array.from(heroScores.entries())
            .filter(([, entry]) => entry.isMow && rosterLookup.find(entry.name))
            .sort((a, b) => b[1].score - a[1].score)
          baselineMow =
            scoredMows[0]?.[1].name ??
            Array.from(rosterUnits.mowMap.values())[0] ??
            null
        }

        const baselineComposition = selectedHeroes.join(', ')
        const baselineWithMow = baselineMow
          ? `${baselineComposition} + ${baselineMow}`
          : baselineComposition
        const normalizedBaseline = normalizeTeamComposition(baselineWithMow)
        const exactMatch = compositionLookup.get(normalizedBaseline) ?? null
        const closestMatch =
          exactMatch ??
          scores?.closest(
            parseTeamComposition(baselineWithMow).units,
            plannerBatch('progression_overlap')
          ) ??
          findClosestTeamByOverlap(teamEntries, baselineWithMow)
        const baselineDamage = closestMatch?.damage ?? 0
        const baselineHash =
          exactMatch?.team_hash ?? `synthetic:${normalizedBaseline}`

        bestBuildableTeam = {
          team_hash: baselineHash,
          composition: baselineWithMow,
          meta_team: exactMatch?.metaTeam ?? null,
          damage: baselineDamage,
          all_heroes_owned: true,
          all_heroes_buildable: shouldGateBuildable
            ? parseTeamHeroes(baselineWithMow).every((hero) =>
                isUnitBuildable(hero)
              )
            : false
        }
        bestBuildableIsSuitable = shouldGateBuildable
          ? bestBuildableTeam.all_heroes_buildable
          : null
      }
    }
  }

  const hasHistoryTeam = Boolean(currentTeamRow)
  if (!currentTeamRow && bestBuildableTeam) {
    currentTeamRow = {
      team_hash: bestBuildableTeam.team_hash,
      team_composition: bestBuildableTeam.composition,
      meta_team: bestBuildableTeam.meta_team,
      damage: bestBuildableTeam.damage,
      attack_count: 0,
      boss_type: resolvedBossType ?? '',
      boss_unit_id: resolvedBossUnitId,
      encounter_index: resolvedEncounterIndex,
      rarity_set: resolvedRaritySet,
      season: resolvedSeason
    }
  }

  if (!currentTeamRow) {
    return {
      boss_type: resolvedBossType,
      boss_unit_id: resolvedBossUnitId,
      filters: {
        rarity_set: resolvedRaritySet,
        season: resolvedSeason,
        encounter_index: resolvedEncounterIndex,
        min_attacks: resolvedInput.minAttacks
      },
      team_count: teamLookup.size,
      current_team: null,
      target_team: null,
      current_team_info: null,
      target_team_info: null,
      best_buildable_team: null,
      best_buildable_info: null,
      best_buildable_is_suitable: null,
      is_optimal: false,
      is_optimal_from_history: false,
      is_optimal_from_roster: false,
      history_equals_roster: true,
      optimal_message: null,
      upgrade_path: [],
      upgrade_path_from_history: [],
      upgrade_path_from_roster: [],
      total_damage_increase: 0,
      total_damage_increase_from_history: 0,
      total_damage_increase_from_roster: 0,
      final_team: null,
      message: 'No deployable team data found for the provided roster'
    }
  }

  /** The best lineup, when it is clearly better than this team; else null. */
  const betterThan = (
    hash: string,
    damage: number | null | undefined
  ): TeamEntry | null => {
    const standing = teamLookup.get(hash)?.standing
    if (!topTeam || standing === 'best' || standing === 'even') return null
    return topTeam.team_hash !== hash && topTeam.damage > (damage ?? 0)
      ? topTeam
      : null
  }
  const pathTo = (
    target: TeamEntry | null,
    composition: string | null,
    damage: number | null | undefined
  ) =>
    target && composition
      ? buildSyntheticUpgradePath({
          baselineComposition: composition,
          baselineDamage: damage ?? 0,
          targetTeam: target,
          heroScores,
          rosterLookup,
          compositionLookup
        })
      : { path: [], totalIncrease: 0 }

  const historyTarget = hasHistoryTeam
    ? betterThan(currentTeamRow.team_hash, currentTeamRow.damage)
    : null
  const { path: upgradePathFromHistory, totalIncrease: historyIncrease } =
    pathTo(
      historyTarget,
      currentTeamRow.team_composition ?? resolvedInput.currentTeam,
      currentTeamRow.damage
    )

  // A made-up team from partly owned heroes always aims at the best lineup.
  const rosterTarget = bestBuildableTeam
    ? (betterThan(bestBuildableTeam.team_hash, bestBuildableTeam.damage) ??
      syntheticTargetTeam)
    : null
  const { path: upgradePathFromRoster, totalIncrease: rosterIncrease } = pathTo(
    rosterTarget,
    bestBuildableTeam?.composition ?? null,
    bestBuildableTeam?.damage
  )

  const targetTeam =
    (hasHistoryTeam ? historyTarget : rosterTarget) ??
    teamLookup.get(currentTeamRow.team_hash) ??
    null
  const currentTeamComposition =
    currentTeamRow.team_composition ??
    (resolvedInput.currentTeam
      ? normalizeTeamComposition(resolvedInput.currentTeam)
      : null)
  const currentDamage = Math.round(currentTeamRow.damage ?? 0)

  const targetTeamComposition =
    targetTeam?.composition ?? currentTeamComposition

  const rosterIsBuildable = bestBuildableIsSuitable ?? true

  const upgradePath = hasHistoryTeam
    ? upgradePathFromHistory
    : upgradePathFromRoster
  const totalIncrease = hasHistoryTeam ? historyIncrease : rosterIncrease

  const bestBuildableDamage = bestBuildableTeam?.damage ?? 0

  const isCurrentBestBuildable = bestBuildableTeam
    ? currentTeamRow.team_hash === bestBuildableTeam.team_hash
    : false
  const historyEqualsRoster =
    hasHistoryTeam && bestBuildableTeam
      ? currentTeamRow.team_hash === bestBuildableTeam.team_hash
      : true

  const isOptimalFromHistory = hasHistoryTeam && !historyTarget
  const isOptimalFromRoster =
    Boolean(bestBuildableTeam) && !rosterTarget && rosterIsBuildable

  const isOptimal = hasHistoryTeam ? isOptimalFromHistory : isOptimalFromRoster

  let optimalMessage: string | null = null
  if (isOptimal) {
    if (
      hasHistoryTeam &&
      topTeam &&
      currentDamage > Math.round(topTeam.damage)
    ) {
      optimalMessage = 'Exceeds Meta'
    }
  } else if (isCurrentBestBuildable && upgradePath.length > 0) {
    optimalMessage =
      bestBuildableIsSuitable === false
        ? "You're at your best available team. Upgrade unit strength to progress further."
        : "You're at your best deployable team. Unlock new heroes to progress further."
  } else if (
    bestBuildableTeam &&
    !isCurrentBestBuildable &&
    bestBuildableDamage > currentDamage
  ) {
    optimalMessage = `You could improve by switching to a better team you already own (+${Math.round(bestBuildableDamage - currentDamage).toLocaleString()} damage).`
  }

  return {
    boss_type: resolvedBossType,
    boss_unit_id: resolvedBossUnitId,
    filters: {
      rarity_set: resolvedRaritySet,
      season: resolvedSeason,
      encounter_index: resolvedEncounterIndex,
      min_attacks: resolvedInput.minAttacks
    },
    team_count: teamLookup.size,
    current_team: hasHistoryTeam ? currentTeamComposition : null,
    target_team: targetTeamComposition,
    current_team_info:
      hasHistoryTeam && currentTeamRow.team_hash
        ? {
            id: currentTeamRow.team_hash,
            composition: currentTeamComposition || '',
            damage: currentDamage,
            meta_team: currentTeamRow.meta_team
          }
        : null,
    target_team_info: targetTeam
      ? {
          id: targetTeam.team_hash,
          composition: targetTeam.composition,
          damage: Math.round(targetTeam.damage),
          meta_team: targetTeam.metaTeam
        }
      : null,
    best_buildable_team: bestBuildableTeam?.composition ?? null,
    best_buildable_info: bestBuildableTeam
      ? {
          id: bestBuildableTeam.team_hash,
          composition: bestBuildableTeam.composition,
          damage: Math.round(bestBuildableTeam.damage),
          meta_team: bestBuildableTeam.meta_team
        }
      : null,
    best_buildable_is_suitable: bestBuildableIsSuitable,
    is_optimal: isOptimal,
    is_optimal_from_history: isOptimalFromHistory,
    is_optimal_from_roster: isOptimalFromRoster,
    history_equals_roster: historyEqualsRoster,
    optimal_message: optimalMessage,
    upgrade_path: upgradePath,
    upgrade_path_from_history: upgradePathFromHistory,
    upgrade_path_from_roster: upgradePathFromRoster,
    total_damage_increase: totalIncrease,
    total_damage_increase_from_history: historyIncrease,
    total_damage_increase_from_roster: rosterIncrease,
    final_team: targetTeamComposition,
    meta_team_progressions: metaTeamProgressions
  }
}
