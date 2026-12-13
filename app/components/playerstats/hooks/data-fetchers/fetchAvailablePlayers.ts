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
  const counts = new Map<string, Map<string, number>>()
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
      const account = JSON.stringify([userId, name])
      const totals = counts.get(account) ?? new Map<string, number>()
      const hits = (totals.get(Guild) ?? 0) + 1
      totals.set(Guild, hits)
      counts.set(account, totals)
      const previous = best.get(account)?.guild_code
      if (!previous || hits >= (totals.get(previous) ?? 0)) {
        best.set(account, {
          display_name: name,
          player_id: userId,
          guild_code: Guild
        })
      }
    }
    start += response.data.length
  }
  return [...best.values()]
}

function pickerResults(
  roster: DirectoryPlayer[],
  activity: DirectoryPlayer[],
  guildNames: Map<string, string>
): FetchAvailablePlayersResult {
  // Later season rows replace a roster entry only for that same account.
  const groups = new Map<string, Map<string, string>>()
  for (const info of [...roster, ...activity]) {
    const name = info.display_name?.trim()
    if (!name || !info.guild_code) continue
    const accounts = groups.get(name) ?? new Map<string, string>()
    accounts.set(info.player_id ?? info.guild_code, info.guild_code)
    groups.set(name, accounts)
  }
  const preferred = new Map<string, string>()
  const direct = new Map<string, string>()
  const choices = new Map<string, { player: string; guild: string }>()
  for (const [player, accounts] of groups) {
    const codes = new Set(accounts.values())
    if (codes.size === 1) {
      for (const code of codes) direct.set(player, code)
      continue
    }
    // A name-only link may still identify a single current roster member.
    const members = roster.filter((p) => p.display_name?.trim() === player)
    const active = members[0]?.player_id
    if (members.length === 1 && active) {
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
    let activity: DirectoryPlayer[] = []
    if (guildList.length > 0) {
      try {
        activity = await guildsForSeason(supabase, season, guildList)
      } catch (err) {
        logger.warn({ err }, 'Player search could not load a complete season')
      }
    }

    if (!players.length && !activity.length) {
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
