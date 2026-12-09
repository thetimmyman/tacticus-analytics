import 'server-only'

import type { TypedSupabaseClient } from '@tacticus/app-core/types'

/**
 * Read-only queries shared by both tiers. The player tier passes a client
 * scoped to the caller's own token (RLS applies); the admin tier passes the
 * service client after re-verifying the caller. Nothing here writes.
 */

const PAGE_SIZE = 1000

export class McpQueryError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'McpQueryError'
  }
}

function fail(what: string, cause: unknown): never {
  throw new McpQueryError(`Failed to load ${what}`, { cause })
}

function round(value: number, digits = 0): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export async function latestGuildSeason(
  client: TypedSupabaseClient,
  guildCode: string
): Promise<number | null> {
  const { data, error } = await client
    .from('EOT_GR_data')
    .select('season_num')
    .eq('Guild', guildCode)
    .order('season_num', { ascending: false, nullsFirst: false })
    .limit(1)
  if (error) fail('latest season', error)
  return data?.[0]?.season_num ?? null
}

interface BattleRow {
  Name: string | null
  rarity: string | null
  tier: number | null
  set: number | null
  damageDealt: number | null
  displayName: string | null
  season_num: number | null
}

/** Paged by primary key so a large guild season is read completely or flagged. */
async function fetchBattles(
  client: TypedSupabaseClient,
  guildCode: string,
  seasons: { from: number; to: number },
  maxPages: number
): Promise<{ rows: BattleRow[]; truncated: boolean }> {
  const rows: BattleRow[] = []
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await client
      .from('EOT_GR_data')
      .select('Name, rarity, tier, set, damageDealt, displayName, season_num')
      .eq('Guild', guildCode)
      .eq('damageType', 'Battle')
      .gte('season_num', seasons.from)
      .lte('season_num', seasons.to)
      .order('id', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    if (error) fail('raid battles', error)
    const batch = (data ?? []) as BattleRow[]
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) return { rows, truncated: false }
  }
  return { rows, truncated: true }
}

export async function raidSummary(
  client: TypedSupabaseClient,
  guildCode: string,
  season: number
) {
  const { rows, truncated } = await fetchBattles(
    client,
    guildCode,
    { from: season, to: season },
    20
  )

  const bosses = new Map<
    string,
    {
      boss: string
      rarity: string | null
      tier: number | null
      set: number | null
      battles: number
      total_damage: number
      max_hit: number
    }
  >()
  const members = new Set<string>()
  let totalDamage = 0

  for (const row of rows) {
    const damage = row.damageDealt ?? 0
    totalDamage += damage
    if (row.displayName) members.add(row.displayName)
    const key = `${row.Name ?? 'Unknown'}|${row.rarity ?? ''}|${row.tier ?? ''}|${row.set ?? ''}`
    const entry = bosses.get(key) ?? {
      boss: row.Name ?? 'Unknown',
      rarity: row.rarity,
      tier: row.tier,
      set: row.set,
      battles: 0,
      total_damage: 0,
      max_hit: 0
    }
    entry.battles += 1
    entry.total_damage += damage
    entry.max_hit = Math.max(entry.max_hit, damage)
    bosses.set(key, entry)
  }

  return {
    season,
    battles: rows.length,
    total_damage: totalDamage,
    active_members: members.size,
    truncated,
    bosses: [...bosses.values()]
      .map((boss) => ({
        ...boss,
        avg_damage: boss.battles ? round(boss.total_damage / boss.battles) : 0
      }))
      .sort((a, b) => b.total_damage - a.total_damage)
  }
}

export async function memberTrends(
  client: TypedSupabaseClient,
  guildCode: string,
  latestSeason: number,
  seasonCount: number,
  limit: number
) {
  const from = latestSeason - seasonCount + 1
  const { rows, truncated } = await fetchBattles(
    client,
    guildCode,
    { from, to: latestSeason },
    40
  )

  const byMember = new Map<
    string,
    Map<number, { battles: number; total_damage: number }>
  >()
  for (const row of rows) {
    if (!row.displayName || row.season_num === null) continue
    const seasons = byMember.get(row.displayName) ?? new Map()
    const cell = seasons.get(row.season_num) ?? { battles: 0, total_damage: 0 }
    cell.battles += 1
    cell.total_damage += row.damageDealt ?? 0
    seasons.set(row.season_num, cell)
    byMember.set(row.displayName, seasons)
  }

  const seasonList = Array.from({ length: seasonCount }, (_, i) => from + i)
  const members = [...byMember.entries()].map(([member, seasons]) => {
    const series = seasonList.map((season) => ({
      season,
      battles: seasons.get(season)?.battles ?? 0,
      total_damage: seasons.get(season)?.total_damage ?? 0
    }))
    const last = series.at(-1)?.total_damage ?? 0
    const previous = series.at(-2)?.total_damage ?? 0
    return {
      member,
      series,
      change_pct:
        series.length > 1 && previous > 0
          ? round(((last - previous) / previous) * 100, 1)
          : null
    }
  })

  members.sort(
    (a, b) =>
      (b.series.at(-1)?.total_damage ?? 0) -
      (a.series.at(-1)?.total_damage ?? 0)
  )

  return {
    seasons: seasonList,
    truncated,
    member_count: members.length,
    members: members.slice(0, limit)
  }
}

export async function memberPerformance(
  client: TypedSupabaseClient,
  guildCode: string,
  season: number,
  options: { member?: string; limit: number }
) {
  const { data, error } = await client.rpc('get_player_boss_performance', {
    guild_code_param: guildCode,
    season_param: String(season)
  })
  if (error) fail('member performance', error)

  const rows = data ?? []
  const needle = options.member?.toLowerCase()
  const byMember = new Map<
    string,
    {
      member: string
      battles: number
      est_total_damage: number
      biggest_hit: number
      weighted_vs_guild: number
      bosses: Array<{
        boss: string
        rarity: string
        tier: number
        battles: number
        avg_damage: number
        biggest_hit: number
        vs_guild_avg_pct: number
      }>
    }
  >()

  for (const row of rows) {
    if (needle && !row.display_name?.toLowerCase().includes(needle)) continue
    const entry = byMember.get(row.display_name) ?? {
      member: row.display_name,
      battles: 0,
      est_total_damage: 0,
      biggest_hit: 0,
      weighted_vs_guild: 0,
      bosses: []
    }
    entry.battles += row.battle_count
    entry.est_total_damage += row.player_avg * row.battle_count
    entry.biggest_hit = Math.max(entry.biggest_hit, row.biggest_hit)
    entry.weighted_vs_guild += row.player_vs_guild_avg * row.battle_count
    entry.bosses.push({
      boss: row.boss_name,
      rarity: row.rarity,
      tier: row.tier,
      battles: row.battle_count,
      avg_damage: round(row.player_avg),
      biggest_hit: row.biggest_hit,
      vs_guild_avg_pct: round(row.player_vs_guild_avg, 1)
    })
    byMember.set(row.display_name, entry)
  }

  const members = [...byMember.values()]
    .map(({ weighted_vs_guild, bosses, ...entry }) => ({
      ...entry,
      est_total_damage: round(entry.est_total_damage),
      vs_guild_avg_pct: entry.battles
        ? round(weighted_vs_guild / entry.battles, 1)
        : null,
      // Per-boss rows only when one member is asked for, to keep output compact.
      ...(needle ? { bosses } : {})
    }))
    .sort((a, b) => b.est_total_damage - a.est_total_damage)

  return {
    season,
    member_count: members.length,
    members: members.slice(0, options.limit)
  }
}

export async function metaTeams(client: TypedSupabaseClient) {
  const { data, error } = await client
    .from('meta_teams')
    .select('team_name, description, is_meta, match_type, trigger_heroes')
    .order('sort_order', { ascending: true, nullsFirst: false })
    .limit(100)
  if (error) fail('meta teams', error)
  return { teams: data ?? [] }
}

export async function guildWarResults(
  client: TypedSupabaseClient,
  guildCode: string,
  options: { season?: number; limit: number }
) {
  let query = client
    .from('guild_war_matches')
    .select(
      'war_season, war_status, war_result, guild_score, opponent_score, opponent_guild_name, battlefield_level, war_start_date, war_end_date'
    )
    .eq('guild_code', guildCode)
  if (options.season !== undefined)
    query = query.eq('war_season', options.season)
  const { data, error } = await query
    .order('war_start_date', { ascending: false, nullsFirst: false })
    .limit(options.limit)
  if (error) fail('guild war results', error)

  const wars = data ?? []
  const tally = { win: 0, loss: 0, draw: 0, other: 0 }
  for (const war of wars) {
    const result = war.war_result
    if (result === 'win' || result === 'loss' || result === 'draw') {
      tally[result] += 1
    } else {
      tally.other += 1
    }
  }

  return { record: tally, wars }
}

export async function listGuilds(client: TypedSupabaseClient, limit: number) {
  const { data, error } = await client
    .from('guild_config')
    .select('guild_code, display_name, guild_tag, enabled, cluster_code')
    .order('display_name', { ascending: true })
    .limit(limit)
  if (error) fail('guilds', error)
  return { guilds: data ?? [] }
}
