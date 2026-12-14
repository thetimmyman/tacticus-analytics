import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger(
  'components.playerstats.hooks.data-fetchers.fetchAvailablePlayers'
)
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { GUILD_DISPLAY_COMPACT } from '@/app/lib/guild-config-selects'
import { logQuery } from '@tacticus/app-core/performance-monitor'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface FetchAvailablePlayersParams {
  supabase: SupabaseClient
  season: string
  guild: string
  userRole: string
  userDisplayName: string
  clusterCode: string
  isRestricted: boolean
}

export interface FetchAvailablePlayersResult {
  players: string[]
  guildMap: Record<string, string>
  choices?: Record<string, { player: string; guild: string }>
  seasonNames?: Record<string, string>
}

type DirectoryPlayer = {
  display_name: string
  guild_code?: string | null
  player_id?: string | null
}

async function guildsForSeason(
  client: SupabaseClient,
  season: string,
  codes: string[]
) {
  const best = new Map<string, DirectoryPlayer>()
  const byId = new Map<string, { name: string; guild: string }>()
  const counts = new Map<string, Map<string, number>>()
  const leads = (key: string, guild: string, previous?: string | null) => {
    const totals = counts.get(key) ?? new Map<string, number>()
    const hits = (totals.get(guild) ?? 0) + 1
    totals.set(guild, hits)
    counts.set(key, totals)
    return !previous || hits >= (totals.get(previous) ?? 0)
  }
  let start = 0
  let total: number | null = null
  const pageSize = 5000
  // Read oldest first. A later hit breaks a tie, and subsequent pages start
  // after the rows actually returned even when the server limits a page.
  while (total === null || start < total) {
    const end = Math.min(start + pageSize, total ?? pageSize)
    const response = await client
      .from('EOT_GR_data')
      .select(
        'Guild, displayName, userId',
        start === 0 ? { count: 'exact' } : {}
      )
      .in('Guild', codes)
      .eq('Season', season)
      .eq('damageType', 'Battle')
      .in('rarity', ['Legendary', 'Mythic'])
      .gt('damageDealt', 0)
      .order('startedOn', { ascending: true })
      .order('id', { ascending: true })
      .range(start, end - 1)
    if (response.error) throw response.error
    total ??= response.count
    if (total == null || (!response.data.length && total > start)) {
      throw new Error('Player list ended before the last attack')
    }
    for (const { displayName, Guild, userId } of response.data) {
      const name = displayName?.trim()
      if (!name || !Guild || !userId) continue
      // Keep each name searchable, and separately count all hits for the
      // account so a rename cannot split its season across two rosters.
      if (leads(JSON.stringify([userId]), Guild, byId.get(userId)?.guild))
        byId.set(userId, { name, guild: Guild })
      const account = JSON.stringify([userId, name])
      if (leads(account, Guild, best.get(account)?.guild_code)) {
        best.set(account, {
          display_name: name,
          player_id: userId,
          guild_code: Guild
        })
      }
    }
    start += response.data.length
  }
  // A second account may have used a name in this guild even if its
  // most active guild was somewhere else.
  const playedHere = (id: string, name: string, guild: string) =>
    counts.get(JSON.stringify([id, name]))?.has(guild)
  return { entries: [...best.values()], byId, playedHere }
}

function pickerResults(
  roster: DirectoryPlayer[],
  activity: Awaited<ReturnType<typeof guildsForSeason>> | undefined,
  guildNames: Map<string, string>
): FetchAvailablePlayersResult {
  // Later season rows replace a roster entry only for that same account.
  const groups = new Map<string, Map<string, string>>()
  for (const info of [...roster, ...(activity?.entries ?? [])]) {
    const name = info.display_name?.trim()
    if (!name || !info.guild_code) continue
    const accounts = groups.get(name) ?? new Map<string, string>()
    accounts.set(info.player_id ?? info.guild_code, info.guild_code)
    groups.set(name, accounts)
  }
  const seasonNames = new Map<string, string>()
  const unique = new Map<string, DirectoryPlayer | null>()
  for (const row of roster) {
    const name = row.display_name?.trim()
    if (name) unique.set(name, unique.has(name) ? null : row)
  }
  const resolve = (member?: DirectoryPlayer | null) => {
    const id = member?.player_id
    if (!id || !activity) return
    const played = activity.byId.get(id)
    if (!played) return
    // Resolve the former name only inside its guild. A current member there
    // takes precedence over historical names in the player report.
    if (
      roster.some(
        (row) =>
          row.display_name?.trim() === played.name &&
          row.guild_code === played.guild &&
          row.player_id !== id
      )
    )
      return
    for (const other of groups.get(played.name)?.keys() ?? []) {
      if (other !== id && activity.playedHere(other, played.name, played.guild))
        return
    }
    return played
  }
  const preferred = new Map<string, string>()
  const direct = new Map<string, string>()
  const choices = new Map<string, { player: string; guild: string }>()
  for (const [player, accounts] of groups) {
    const codes = new Set(accounts.values())
    const member = unique.get(player)
    if (codes.size === 1) {
      const played = resolve(member)
      for (const code of codes) direct.set(player, played?.guild ?? code)
      if (
        played &&
        played.guild !== member?.guild_code &&
        played.name !== player
      )
        seasonNames.set(player, played.name)
      continue
    }
    // A name-only link may still identify a single current roster member.
    const active = member?.player_id
    if (active) {
      const code = accounts.get(active)
      if (code) preferred.set(player, code)
    }
    for (const guild of [...codes].sort()) {
      const title =
        player +
        ' · ' +
        (guildNames.get(guild) ?? formatGuildDisplayLabel(null, guild))
      let label = title
      for (let i = 2; groups.has(label) || choices.has(label); i++)
        label = title + ' (' + i + ')'
      choices.set(label, { player, guild })
    }
  }
  return {
    players: [...direct.keys(), ...choices.keys()].sort((a, b) =>
      a.localeCompare(b)
    ),
    guildMap: Object.fromEntries(
      [...direct, ...preferred].sort(([a], [b]) => a.localeCompare(b))
    ),
    ...(seasonNames.size
      ? { seasonNames: Object.fromEntries(seasonNames) }
      : {}),
    ...(choices.size > 0 ? { choices: Object.fromEntries(choices) } : {})
  }
}

export async function fetchAvailablePlayers(
  params: FetchAvailablePlayersParams
): Promise<FetchAvailablePlayersResult> {
  const {
    supabase,
    season,
    guild,
    userRole,
    userDisplayName,
    clusterCode,
    isRestricted
  } = params

  if (!season) {
    return { players: [], guildMap: {} }
  }

  if (isRestricted && userDisplayName) {
    return {
      players: [userDisplayName],
      guildMap: { [userDisplayName]: guild }
    }
  }

  try {
    logQuery('PlayerStatsController', 'fetchAvailablePlayers')

    const labels = new Map<string, string>()
    const guildAccumulator = new Set<string>()
    if (guild) {
      guildAccumulator.add(guild)
    }

    let players: DirectoryPlayer[] = []
    const role = (userRole || '').toLowerCase()

    const fetchMapping = async (guilds: string[]) => {
      const { data, error } = await supabase
        .from('player_mapping')
        .select('display_name, guild_code, player_id')
        .in('guild_code', guilds)
        .eq('is_current', true)

      if (error) throw error
      return data ?? []
    }

    if (role === 'member') {
      if (userDisplayName) {
        players = [{ display_name: userDisplayName, guild_code: guild }]
      }
    } else if (role === 'officer') {
      players = await fetchMapping([guild])
    } else if (role === 'leader') {
      if (clusterCode) {
        const { data: guildRows, error: guildError } = await supabase
          .from('guild_config')
          .select(GUILD_DISPLAY_COMPACT)
          .eq('cluster_code', clusterCode)
          .eq('enabled', true)

        if (guildError) throw guildError

        for (const info of guildRows ?? [])
          labels.set(info.guild_code, formatGuildDisplayLabel(info))
        const guildCodes = (guildRows || []).map((row) => row.guild_code)
        if (guildCodes.length === 0) {
          guildCodes.push(guild)
        }
        guildCodes.forEach((code) => {
          if (code) guildAccumulator.add(code)
        })

        players = await fetchMapping(guildCodes)
      } else {
        players = await fetchMapping([guild])
      }
    } else {
      players = await fetchMapping([guild])
    }

    players.forEach((player) => {
      if (player.guild_code) {
        guildAccumulator.add(String(player.guild_code))
      }
    })

    const guildList = Array.from(guildAccumulator).filter(Boolean)
    let activity: Awaited<ReturnType<typeof guildsForSeason>> | undefined
    if (guildList.length > 0) {
      try {
        activity = await guildsForSeason(supabase, season, guildList)
      } catch (err) {
        logger.warn({ err }, 'Player search could not load a complete season')
      }
    }

    if (!players.length && !activity?.entries.length) {
      if (userDisplayName) {
        return {
          players: [userDisplayName],
          guildMap: { [userDisplayName]: guild }
        }
      }
      return { players: [], guildMap: {} }
    }

    return pickerResults(players, activity, labels)
  } catch (error) {
    logger.error({ err: error }, 'Error in fetchAvailablePlayers')

    if (userDisplayName) {
      return {
        players: [userDisplayName],
        guildMap: { [userDisplayName]: guild }
      }
    }
    return { players: [], guildMap: {} }
  }
}
