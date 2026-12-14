import type { BossData } from '../types'

export type SeasonTeam = {
  current_team?: string | null
  rarity_set?: string | null
  encounter_index?: number | null
}

/** The season lookup supplies one representative team per boss, not one per fight. */
export function matchesEncounter(fight: BossData, team?: SeasonTeam) {
  return Boolean(
    team?.current_team &&
    team.rarity_set === fight.rarity_set &&
    (team.encounter_index ?? 0) === fight.encounter_index
  )
}

export function previewLineup(fight: BossData, hasHistory: boolean) {
  const used = fight.current_team_info?.composition || fight.current_team
  if (hasHistory && used)
    return {
      label: 'Most used',
      composition: used,
      damage: fight.current_team_info?.damage_p90
    }
  const available =
    fight.best_buildable_info?.composition || fight.best_buildable_team
  if (available)
    return {
      label: 'From your roster',
      composition: available,
      damage: fight.best_buildable_info?.damage_p90
    }
  const target = fight.target_team_info?.composition || fight.target_team
  if (target)
    return {
      label: 'Target lineup',
      composition: target,
      damage: fight.target_team_info?.damage_p90
    }
  const top = fight.recommendations[0]
  if (top?.team_composition)
    return {
      label: 'Global example',
      composition: top.team_composition,
      damage: top.damage_p90
    }
  return null
}
