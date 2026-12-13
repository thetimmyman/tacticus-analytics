import type { BattleSignalRow } from '@/app/lib/war/battle-signals'

export type RangeOption = import('@/app/lib/war/war-range').WarRange

export type WarRow = {
  war_id: string
  opponent_guild_name: string | null
  war_result: string | null
  guild_score: number | null
  opponent_score: number | null
  war_start_date: string | null
  war_end_date: string | null
  war_season: number | null
  battlefield_level: number | null
  raw_loki_data?: unknown
}

export type PlayerAgg = {
  playerId: string
  player: string
  wars: number
  attempts: number
  wins: number
  scored: number
  score: number | null
  avgScore: number | null
  winRate: number
}
export type PlayerActivity = Omit<PlayerAgg, 'wars' | 'winRate'> & {
  winRate: number | null
  warsParticipated: number
  totalWars: number
  participationRate: number | null
  lastActiveWarDate: string | null
  warsInactive: number
}

export type AttemptRow = BattleSignalRow & {
  war_id: string
  // Aggregation key; player_name collides across members.
  player_id: string | null
  player_name: string | null
  is_guild_member: boolean | null
  zone_id: string | null
  damage_dealt: number | null
  score_earned: number | null
  attempt_result: string | null
  attempt_status: string | null
  attacker_units_lost: number | null
  attempt_end_time: string | null
}

/** Keyed by stable Loki userId (`player_id`); `label` is display-only. */
export type WarMember = {
  playerId: string
  label: string
}

export type WarPointsRow = {
  playerId: string
  player: string
  wars: number
  attempts: number
  total: number
  atk: number
  buf: number
  bon: number
  tok: number
  suc: number
  cnt16: number
  cnt14: number
  cnt12: number
  cnt11: number
  cln: number
  failN: number
  failM: number
}

export type WarPointsSummary = {
  players: WarPointsRow[]
  chartMax: number
  totalAttempts: number
}
