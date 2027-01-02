import type { FightComparison, RankedLineup } from './lineup-evidence'
import type {
  OwnershipState,
  StrengthState,
  StrengthThresholds
} from '@/app/lib/meta/roster-strength'

export type TeamInfo = {
  id: string
  composition: string
  damage: number
  meta_team: string | null
}

export type UpgradeStep = {
  step_index: number
  from_team: string
  to_team: string
  swapped_out: string
  swapped_in: string
  swap_out: string
  swap_in: string
  damage_increase: number
  damage_gain: number
  percent_increase: number
  new_damage: number
  meta_team: string | null
  is_owned: boolean | null
  ownership_state?: OwnershipState | null
  strength_state?: StrengthState | null
  power?: number | null
  power_source?: 'provided' | 'derived' | null
  required_power?: number | null
  strength_score?: number | null
  threshold_source?: StrengthThresholds['source'] | null
  next_node_id: string
}

export type MetaTeamProgressionState = StrengthState | 'Owned'

export type MetaTeamProgression = {
  meta_team: string | null
  target_team: TeamInfo | null
  lowest_buildable_team: TeamInfo | null
  best_buildable_team: TeamInfo | null
  upgrade_path: UpgradeStep[]
  total_damage_increase: number
  worst_state: MetaTeamProgressionState | null
  is_buildable: boolean
}

/** One lineup of one fight, best first, with the battles behind its place. */
export interface BossRecommendation extends RankedLineup {
  rarity_set: string
  sub_boss_name: string | null
  encounter_index: number
  season: string
  boss_type: string
}

/** What the lineups of one fight were compared on. */
export interface FightSummary extends Omit<FightComparison, 'lineups'> {
  /** Board id such as GB_Magnus_04; null when the map is not known. */
  map: string | null
  /** Seasons that supplied battles, newest first. */
  seasons: string[]
  lineup_count: number
  /** Lineups the data cannot tell from the best one. */
  even_count: number
}
