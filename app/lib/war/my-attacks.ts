import { isFailedAttack } from './battle-signals'

/** Rows per page of a player's own attack history. */
export const MY_ATTACKS_DEFAULT_LIMIT = 20
export const MY_ATTACKS_MAX_LIMIT = 50
/** Keeps an offset scan bounded; a player has far fewer attacks than this. */
export const MY_ATTACKS_MAX_OFFSET = 5000

export type MyAttackOutcome = 'win' | 'loss' | 'unknown'

export interface MyAttackUnit {
  id: string
  name: string
  shortCode: string
  /** Filled client-side from the hero catalog. */
  portraitUrl?: string
  /** Positive = alive; null = dead; undefined = no HP data. */
  remainingHp?: number | null
  startingHp?: number
}

export interface MyAttack {
  id: string
  warId: string
  opponentGuildName: string | null
  /** Raw zone type; format with `zoneDisplayName` where it is shown. */
  zoneType: string | null
  /** ISO time the attack ended; null when the import did not carry one. */
  time: string | null
  outcome: MyAttackOutcome
  /** Null when the import carried no score. */
  score: number | null
  attackerUnits: MyAttackUnit[]
  defenderUnits: MyAttackUnit[]
  defenderName: string | null
}

export interface MyAttacksPage {
  /** False when the caller has no linked player profile or guild. */
  linked: boolean
  attacks: MyAttack[]
  hasMore: boolean
}

/** Columns the route reads; nothing from the raw import payload leaves the server. */
export const MY_ATTACK_COLUMNS =
  'id, war_id, zone_type, attempt_end_time, attempt_result, score_earned, attacker_units_json, defender_units_json, attacker_units_lost, defender_player_name'

export interface MyAttackRow {
  id: string
  war_id: string
  zone_type: string | null
  attempt_end_time: string | null
  attempt_result: string | null
  score_earned: number | null
  attacker_units_json: unknown
  defender_units_json: unknown
  attacker_units_lost: number | null
  defender_player_name: string | null
}

function readInt(
  raw: string | null,
  fallback: number,
  min: number,
  max: number
): number {
  if (raw === null || !/^\d{1,9}$/.test(raw.trim())) return fallback
  return Math.min(max, Math.max(min, Number.parseInt(raw, 10)))
}

export function parseMyAttacksPaging(params: URLSearchParams): {
  offset: number
  limit: number
} {
  return {
    offset: readInt(params.get('offset'), 0, 0, MY_ATTACKS_MAX_OFFSET),
    limit: readInt(
      params.get('limit'),
      MY_ATTACKS_DEFAULT_LIMIT,
      1,
      MY_ATTACKS_MAX_LIMIT
    )
  }
}

function humanizeUnitId(unitId: string): string {
  return unitId
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (s) => s.toUpperCase())
    .trim()
}

function shortCode(unitId: string): string {
  const capitals = unitId.replace(/[^A-Z]/g, '')
  return capitals.length >= 2
    ? capitals.slice(0, 2)
    : unitId.slice(0, 2).toUpperCase()
}

export function parseMyAttackUnits(raw: unknown): MyAttackUnit[] {
  if (!Array.isArray(raw)) return []
  const units: MyAttackUnit[] = []
  for (const entry of raw) {
    if (entry === null || typeof entry !== 'object') continue
    const unit = entry as Record<string, unknown>
    const id = unit.unitId ?? unit.heroKey
    if (typeof id !== 'string' || id.length === 0) continue
    const before = unit.remainingHPBefore
    const after = unit.remainingHPAfter
    const startingHp = typeof before === 'number' ? before : undefined
    units.push({
      id,
      name: humanizeUnitId(id),
      shortCode: shortCode(id),
      startingHp,
      remainingHp:
        typeof after === 'number'
          ? after
          : startingHp !== undefined
            ? null
            : undefined
    })
  }
  return units
}

/**
 * The recorded `attempt_result` reads `win` for partial-damage attacks, so a win
 * also needs the defenders to have been cleared (same rule as the war reports).
 */
export function resolveMyAttackOutcome(row: MyAttackRow): MyAttackOutcome {
  if (row.attempt_result == null) return 'unknown'
  return isFailedAttack(row) ? 'loss' : 'win'
}

export function toMyAttack(
  row: MyAttackRow,
  opponentGuildName: string | null
): MyAttack {
  return {
    id: row.id,
    warId: row.war_id,
    opponentGuildName,
    zoneType: row.zone_type,
    time: row.attempt_end_time,
    outcome: resolveMyAttackOutcome(row),
    score: row.score_earned,
    attackerUnits: parseMyAttackUnits(row.attacker_units_json),
    defenderUnits: parseMyAttackUnits(row.defender_units_json),
    defenderName: row.defender_player_name
  }
}
