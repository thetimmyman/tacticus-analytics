import {
  normalizeRarity,
  getAllRaritiesWithData
} from '@tacticus/app-core/rarity-utils'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('explore.utils')
import type { ExplorePrivacyMode } from '@tacticus/app-core/explore-privacy'
import type { GuildSnapshot } from '@tacticus/app-core/database-extensions'
import type { BossHit, RawBossHit, VOTLWChampion, GuildData } from './types'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'

export const EXPLORE_PRIVACY_MODES: ExplorePrivacyMode[] = [
  'public',
  'hide_primes',
  'hide_players',
  'obfuscate_values',
  'hide_all'
]

const isExplorePrivacyMode = (value: string): value is ExplorePrivacyMode =>
  EXPLORE_PRIVACY_MODES.includes(value as ExplorePrivacyMode)

const normalizeSnapshotMetaTeam = (value: unknown): string => {
  if (typeof value !== 'string') return 'Other'

  const trimmedValue = value.trim()
  if (!trimmedValue || trimmedValue.toLowerCase() === 'unknown') return 'Other'

  // The DB owns classification; stay open so a new label needs no browser release.
  return trimmedValue
}

function integer(value: unknown, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim()))
    return null
  const n = Number(value)
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null
}
export const normalizeTopBossHits = (rawHits: unknown): BossHit[] => {
  let hits: RawBossHit[] = []

  if (Array.isArray(rawHits)) {
    hits = rawHits as RawBossHit[]
  } else if (typeof rawHits === 'string') {
    try {
      const parsed = JSON.parse(rawHits)
      if (Array.isArray(parsed)) {
        hits = parsed as RawBossHit[]
      }
    } catch (error) {
      logger.warn({ error: error }, 'Failed to parse top_boss_hits payload')
    }
  }

  return hits.reduce((acc: BossHit[], hit: RawBossHit) => {
    if (!hit) return acc

    const rawRarity = hit.rarity ?? hit?.rarity_name ?? null
    const finalRarity = normalizeRarity(rawRarity) ?? 'Unknown'

    const rawDamage = Number(
      hit.damage ?? hit.damageDealt ?? hit.damage_dealt ?? 0
    )
    const damage = Number.isFinite(rawDamage) ? rawDamage : 0

    const setNumber = integer(hit.set ?? hit.boss_set ?? hit.set_level, 4)
    const encounterId = integer(hit.encounterId ?? hit.encounter_id, 2)
    const heroDetails = hit.heroDetails ?? hit.hero_details ?? null
    const tier = integer(hit.tier ?? hit.boss_tier)

    const normalizedHit: BossHit = {
      key: 'hit-' + acc.length,
      boss: hit.boss ?? hit.boss_name ?? hit.Name ?? 'Unknown Boss',
      player:
        hit.player ?? hit.player_name ?? hit.displayName ?? 'Unknown Player',
      damage,
      rarity: finalRarity,
      set: setNumber,
      encounterId,
      tier,
      heroDetails,
      metaTeam: normalizeSnapshotMetaTeam(hit.metaTeam)
    }

    acc.push(normalizedHit)
    return acc
  }, [])
}

export const isVotlwChampion = (value: unknown): value is VOTLWChampion => {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<VOTLWChampion>
  return (
    typeof candidate.player === 'string' && typeof candidate.points === 'number'
  )
}

export const transformGuildSnapshot = (snapshot: GuildSnapshot): GuildData => {
  const normalizedHits = normalizeTopBossHits(snapshot.top_boss_hits ?? null)
  const rarities = getAllRaritiesWithData(normalizedHits)
  const champions: VOTLWChampion[] = Array.isArray(snapshot.votlw_champions)
    ? (snapshot.votlw_champions as unknown[]).filter(isVotlwChampion)
    : []
  const rawPrivacyMode = snapshot.explore_privacy_mode
  // PostgREST returns text columns as strings.
  let parsedPrivacyMode: unknown = rawPrivacyMode
  if (typeof rawPrivacyMode === 'string' && rawPrivacyMode.startsWith('[')) {
    try {
      parsedPrivacyMode = JSON.parse(rawPrivacyMode)
    } catch {
      /* keep as string */
    }
  }
  const normalizedPrivacyMode = Array.isArray(parsedPrivacyMode)
    ? parsedPrivacyMode
        .filter((m): m is string => typeof m === 'string')
        .filter(isExplorePrivacyMode)
    : typeof parsedPrivacyMode === 'string' &&
        isExplorePrivacyMode(parsedPrivacyMode)
      ? parsedPrivacyMode
      : 'public'
  const resolvedPrivacyMode =
    Array.isArray(normalizedPrivacyMode) && normalizedPrivacyMode.length === 0
      ? 'public'
      : normalizedPrivacyMode

  return {
    guild_code: snapshot.guild_code,
    guild_tag: snapshot.guild_tag?.trim() || null,
    guild_name: formatGuildDisplayLabel(
      {
        display_name: snapshot.guild_name,
        guild_tag: snapshot.guild_tag,
        guild_code: snapshot.guild_code
      },
      snapshot.guild_code
    ),
    cluster_code: snapshot.cluster_code,
    cluster_name: snapshot.cluster_name,
    // Empty means the snapshot did not say; the page shows a dash, not a guess.
    season: snapshot.season?.toString() || '',
    current_gr_ranking: snapshot.rank ?? null,
    current_war_rank: snapshot.war_rank ?? null,
    war_rank: snapshot.war_rank ?? null,
    total_battles: snapshot.total_battles ?? 0,
    active_players: snapshot.active_players ?? 0,
    total_damage: snapshot.total_damage ?? 0,
    avg_damage_per_battle: snapshot.avg_damage_per_battle ?? 0,
    top_boss_hits: normalizedHits,
    available_rarities: rarities,
    veteran_count: snapshot.veteran_count || 0,
    votlw_champions: champions,
    last_updated: snapshot.last_updated ?? '',
    explore_privacy_mode: resolvedPrivacyMode,
    explore_obfuscation_percent: snapshot.explore_obfuscation_percent ?? null,
    obfuscationPercent: snapshot.obfuscationPercent ?? undefined,
    originalTotalDamage: snapshot.originalTotalDamage ?? undefined,
    originalAvgDamagePerBattle:
      snapshot.originalAvgDamagePerBattle ?? undefined,
    isObfuscated: snapshot.isObfuscated ?? undefined
  }
}
