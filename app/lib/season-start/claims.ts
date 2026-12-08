import { Errors } from '@/app/lib/errors/AppError'
import type { SeasonLineupEntry } from '@/app/lib/loki/season-configs'
import { prettyBossName } from '@/app/lib/resolvers/boss-identity'

/** Rarity tiers of the opening bosses: 1 Uncommon, 2 Rare, 3 Epic. */
export type ClaimTier = 1 | 2 | 3

export const CLAIM_TIERS: readonly ClaimTier[] = [1, 2, 3]

export const CLAIM_TIER_LABEL: Record<ClaimTier, string> = {
  1: 'Uncommon',
  2: 'Rare',
  3: 'Epic'
}

/** One claimable boss: a tier, a set within it, and the boss in that slot. */
export interface ClaimSlot {
  tier: ClaimTier
  set: number
  bossName: string
}

/** A claimed slot as the API returns it. */
export interface SeasonStartClaim {
  tier: ClaimTier
  set: number
  playerId: string
  playerName: string
  /** True when an officer or leader made the claim for the member. */
  assigned: boolean
}

export interface ClaimRosterEntry {
  playerId: string
  name: string
}

export interface SeasonStartBoard {
  season: number
  slots: ClaimSlot[]
  claims: SeasonStartClaim[]
  /** The signed-in member's own player id, when they have one in this guild. */
  me: string | null
  /** Officers and leaders may claim for, and clear, any member. */
  canManage: boolean
  /** Current guild members; only sent to those who can manage. */
  roster: ClaimRosterEntry[]
}

export interface ClaimRow {
  tier: number
  set_index: number
  player_id: string
  claimed_by: string
}

/** Columns the API reads from season_start_claims. */
export const CLAIM_COLUMNS = 'tier, set_index, player_id, claimed_by'

export const slotKey = (slot: { tier: number; set: number }): string =>
  `${slot.tier}.${slot.set}`

/** "E3" for the third Epic set; sets are shown one based. */
export const slotLabel = (slot: { tier: ClaimTier; set: number }): string =>
  `${CLAIM_TIER_LABEL[slot.tier][0]}${slot.set + 1}`

const isTier = (value: unknown): value is ClaimTier =>
  value === 1 || value === 2 || value === 3

/**
 * The claimable opening bosses of a season: the main boss of every Uncommon,
 * Rare and Epic set in its lineup, ordered by tier then set. Empty when the
 * season's lineup is not known.
 */
export function claimSlotsFromLineup(
  lineup: SeasonLineupEntry | null
): ClaimSlot[] {
  if (!lineup) return []
  const seen = new Set<string>()
  const slots: ClaimSlot[] = []
  for (const encounter of lineup.encounters) {
    if (encounter.encounterIndex !== 0) continue
    const tier = encounter.rarityIndex
    if (!isTier(tier)) continue
    if (!Number.isInteger(encounter.set) || encounter.set < 0) continue
    if (encounter.set > 4) continue
    if (typeof encounter.bossType !== 'string' || !encounter.bossType) continue
    const key = slotKey({ tier, set: encounter.set })
    if (seen.has(key)) continue
    seen.add(key)
    slots.push({
      tier,
      set: encounter.set,
      bossName: prettyBossName(encounter.bossType)
    })
  }
  return slots.sort((a, b) => a.tier - b.tier || a.set - b.set)
}

export function parseSeasonNumber(value: unknown): number {
  const text = typeof value === 'number' ? String(value) : value
  if (typeof text !== 'string' || !/^[1-9][0-9]{0,5}$/.test(text.trim())) {
    throw Errors.validation('Season must be a positive whole number', {
      field: 'season'
    })
  }
  return Number.parseInt(text.trim(), 10)
}

function parsePlayerId(value: unknown): string | null {
  if (value === undefined || value === null) return null
  const id = typeof value === 'string' ? value.trim() : ''
  if (!id || id.length > 128) {
    throw Errors.validation('Player id is not valid', { field: 'playerId' })
  }
  return id
}

export interface ClaimRequest {
  season: number
  tier: ClaimTier
  set: number
  /** The member the slot is for; null means the signed-in member. */
  playerId: string | null
}

/**
 * Validates a claim body. Only the listed fields are read; the guild and the
 * author never come from the request.
 */
export function parseClaimBody(value: unknown): ClaimRequest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw Errors.validation('Request body must be a JSON object')
  }
  const body = value as Record<string, unknown>
  const season = parseSeasonNumber(body.season)
  if (!isTier(body.tier)) {
    throw Errors.validation('Tier must be 1, 2 or 3', { field: 'tier' })
  }
  const set = body.set
  if (typeof set !== 'number' || !Number.isInteger(set) || set < 0 || set > 4) {
    throw Errors.validation('Set must be a whole number from 0 to 4', {
      field: 'set'
    })
  }
  return {
    season,
    tier: body.tier,
    set,
    playerId: parsePlayerId(body.playerId)
  }
}

/** Joins stored claims to member names; a claim made by someone else is `assigned`. */
export function toClaims(
  rows: ClaimRow[],
  names: ReadonlyMap<string, string>,
  playerUsers: ReadonlyMap<string, string>
): SeasonStartClaim[] {
  return rows
    .filter((row) => isTier(row.tier))
    .map((row) => ({
      tier: row.tier as ClaimTier,
      set: row.set_index,
      playerId: row.player_id,
      playerName: names.get(row.player_id) ?? 'Former member',
      assigned: playerUsers.get(row.player_id) !== row.claimed_by
    }))
    .sort((a, b) => a.tier - b.tier || a.set - b.set)
}
