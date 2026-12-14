import type { Rarity } from '@tacticus/app-core/rarity-utils'
import {
  RARITY_HIERARCHY,
  getRarityPrefix
} from '@tacticus/app-core/rarity-utils'
import { formatDamageWithPrivacy } from '@tacticus/app-core/explore-privacy'
import { formatGuildTag, isGuildUuid } from '@/app/lib/format/guild'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossHit, GuildData } from './types'

export type SortBy =
  'ranking' | 'damage' | 'players' | 'veterans' | 'warRank' | 'average'
export const sorts: Record<SortBy, string> = {
  ranking: 'Raid rank',
  warRank: 'War rank',
  damage: 'Total damage',
  average: 'Avg. damage',
  players: 'Raiders',
  veterans: 'Veterans'
}
export const pageSizes = [10, 20, 50, 100]
export const maxComparison = 3
export const count = new Intl.NumberFormat('en-US')
export const present = (value: number | null | undefined) =>
  value == null ? '—' : count.format(value)

export function displayDamage(
  value: number | null | undefined,
  approximate?: boolean
) {
  if (value == null) return '—'
  return formatDamageWithPrivacy(
    value,
    approximate ? 'obfuscate_values' : 'public'
  )
}

export function guildTag(guild: GuildData) {
  const tag = formatGuildTag(guild)
  return tag === 'Guild' || isGuildUuid(tag) || tag === guild.guild_name
    ? ''
    : tag
}
export function hasPublicStats(guild: GuildData) {
  return (
    guild.total_battles > 0 ||
    guild.total_damage > 0 ||
    guild.active_players > 0 ||
    !!guild.top_boss_hits?.length ||
    !!guild.hasHighlights
  )
}

export function filterPublicGuilds(
  guilds: GuildData[],
  cluster: string,
  search: string
) {
  const term = search
    .trim()
    .replace(/^\[([^\]]+)\]$/, '$1')
    .toLowerCase()
  return guilds.filter((guild) => {
    if (!hasPublicStats(guild)) return false
    if (cluster !== 'all' && (guild.cluster_code || 'Independent') !== cluster)
      return false
    return (
      !term ||
      [
        guild.guild_name,
        guild.guild_code,
        guild.guild_tag,
        guild.cluster_name,
        guild.cluster_code
      ].some(
        (value) =>
          value && !isGuildUuid(value) && value.toLowerCase().includes(term)
      )
    )
  })
}
export function warRank(row: GuildData) {
  return row.current_war_rank || row.war_rank || null
}
export function sortValue(row: GuildData, sort: SortBy) {
  switch (sort) {
    case 'ranking':
      return row.current_gr_ranking || null
    case 'warRank':
      return warRank(row)
    case 'players':
      return row.active_players
    case 'veterans':
      return row.veteran_count
    case 'average':
      return row.avg_damage_per_battle
    case 'damage':
      return row.total_damage
  }
}
const names = new Intl.Collator('en', { sensitivity: 'base', numeric: true })
export function orderGuilds(rows: GuildData[], sort: SortBy) {
  const sign = sort === 'ranking' || sort === 'warRank' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort),
      y = sortValue(b, sort)
    const diff =
      x == null ? (y == null ? 0 : 1) : y == null ? -1 : sign * (x - y)
    return (
      diff ||
      names.compare(a.guild_name, b.guild_name) ||
      names.compare(a.guild_code, b.guild_code)
    )
  })
}
export function pageForSize(page: number, before: number, after: number) {
  return 1 + Math.floor(((page - 1) * before) / after)
}
export function selectedGuilds(keys: string[], guilds: GuildData[]) {
  const index = new Map(
    guilds.filter(hasPublicStats).map((row) => [row.guild_code, row])
  )
  return keys.flatMap((key) => index.get(key) ?? [])
}
export function stageName(hit: BossHit) {
  if (hit.rarity === 'Unknown') return 'Stage unknown'
  return hit.set == null
    ? hit.rarity
    : getRarityPrefix(hit.rarity) + (hit.set + 1)
}
export function encounterName(slot: number | null) {
  return slot === 0
    ? 'Main boss'
    : slot === 1 || slot === 2
      ? 'Prime ' + slot
      : 'Unclassified'
}
export function encounters(
  hits: BossHit[],
  rarities: Rarity[],
  includeUnknown = false
) {
  const groups = new Map<
    string,
    {
      key: string
      hits: BossHit[]
      boss: string
      stage: string
      slot: number | null
      order: number
    }
  >()
  for (const hit of hits) {
    if (
      hit.damage <= 0 ||
      (hit.rarity === 'Unknown'
        ? !includeUnknown
        : !rarities.includes(hit.rarity))
    )
      continue
    const boss = getBossDisplayName(hit.boss)
    const key = JSON.stringify([hit.rarity, hit.set, hit.encounterId, hit.boss])
    const rarity =
      hit.rarity === 'Unknown'
        ? RARITY_HIERARCHY.length
        : RARITY_HIERARCHY.indexOf(hit.rarity)
    const order =
      10000 * rarity + (hit.set ?? 50) * 100 + (hit.encounterId ?? 9)
    const value = groups.get(key)
    if (value) value.hits.push(hit)
    else
      groups.set(key, {
        key,
        hits: [hit],
        boss,
        stage: stageName(hit),
        slot: hit.encounterId,
        order
      })
  }
  for (const entry of groups.values())
    entry.hits.sort(
      (a, b) => b.damage - a.damage || (b.tier ?? 0) - (a.tier ?? 0)
    )
  return [...groups.values()].sort(
    (a, b) => a.order - b.order || names.compare(a.boss, b.boss)
  )
}
