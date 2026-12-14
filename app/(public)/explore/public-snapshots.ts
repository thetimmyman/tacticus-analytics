import { filterGuildsByPrivacy } from '@tacticus/app-core/explore-privacy'
import type { GuildSnapshot } from '@tacticus/app-core/database-extensions'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import type { dbClient } from '@/app/lib/db/client'
import type { GuildData } from './types'
import { transformGuildSnapshot } from './utils'
type PublicClient = ReturnType<typeof dbClient>

// Use the same public projection on both paths. A card only needs to know if
// highlights exist. The rows themselves stay on the server until disclosure.
const summary =
  'guild_code,guild_name,guild_tag,cluster_code,cluster_name,season,rank,war_rank,active_players,total_battles,total_damage,avg_damage_per_battle,veteran_count,last_updated,explore_privacy_mode,explore_obfuscation_percent'
const cardFields = `${summary},first_hit:top_boss_hits->0->>damage` as const
const detailFields = `${summary},top_boss_hits,votlw_champions` as const
const isTestGuild = (snapshot: GuildSnapshot) => {
  const name = snapshot.guild_name?.toLowerCase() ?? ''
  return snapshot.guild_code === 'TEST' || name.includes('test')
}

const normalizeGuildSnapshot = (
  snapshot: GuildSnapshot | Record<string, unknown>
): GuildSnapshot => {
  const rawMode = (snapshot as { explore_privacy_mode?: unknown })
    .explore_privacy_mode
  const explorePrivacyMode =
    typeof rawMode === 'string'
      ? rawMode
      : Array.isArray(rawMode) &&
          rawMode.every((entry): entry is string => typeof entry === 'string')
        ? rawMode
        : null

  return {
    ...snapshot,
    explore_privacy_mode: explorePrivacyMode
  } as GuildSnapshot
}

export async function readDirectory(client: PublicClient) {
  const rows = await completeRows(
    (from, to) =>
      client
        .from('public_guild_snapshots_explore')
        .select(cardFields, { count: 'exact' })
        .order('rank', { ascending: true, nullsFirst: false })
        .order('guild_code')
        .range(from, to),
    (row) => row.guild_code
  )
  const cards = rows.flatMap((row) => {
    const snapshot = normalizeGuildSnapshot(row)
    if (isTestGuild(snapshot)) return []
    return [
      {
        ...transformGuildSnapshot(snapshot),
        hasHighlights: row.first_hit != null,
        detailsDeferred: true
      }
    ]
  })
  return filterGuildsByPrivacy(cards) as GuildData[]
}

export async function readHighlights(
  client: PublicClient,
  card: GuildData,
  signal: AbortSignal
) {
  const { data, error } = await client
    .from('public_guild_snapshots_explore')
    .select(detailFields)
    .eq('guild_code', card.guild_code)
    .abortSignal(signal)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const current = transformGuildSnapshot(normalizeGuildSnapshot(data))
  if (
    current.guild_code !== card.guild_code ||
    current.season !== card.season ||
    current.last_updated !== card.last_updated
  )
    return null
  return (filterGuildsByPrivacy([current])[0] as GuildData | undefined) ?? null
}
