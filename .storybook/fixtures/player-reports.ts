// Synthetic report reads. The server action is replaced only in Storybook.
import { damageHistoryTrends } from '@/app/lib/player-stats/damage-history'
import type { PlayerStats } from '@/app/components/playerstats/types'

export const reportStory = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-player-reports--') ? id : ''
}
export const reportNames = [
  'Example Atlas',
  'Example Cedar',
  'Example Finch',
  'Example Forge',
  'Example Juniper',
  'Example Beacon',
  'Example North',
  'Example South',
  'Example Lake',
  'Example Vanguard with a long display name',
  'Example Isle',
  'Example River',
  'Example Peak',
  'Example Grove'
]
const encounters = [
  ['Magnus', 'Mythic', 1, 675000, 18.5],
  ['Avatar of Khaine', 'Mythic', 0, 520000, -8.2],
  ['Mortarion', 'Legendary', 3, 488000, 2.8],
  ['Ghazghkull', 'Legendary', 2, 574000, 23.8],
  ['Szarekh', 'Legendary', 1, 439000, 6.2]
] as const

export function reportHits(name: string) {
  const offset = Math.max(0, reportNames.indexOf(name))
  return [0, 1, 2, 3].flatMap((loop) =>
    encounters.map(([bossName, rarity, set, base], i) => {
      const hit = base + (loop - 1) * 48000 - offset * 9000
      const time = Date.UTC(2030, 0, 3 + loop * 2, 9 + i, 11)
      return {
        id: 'example-hit-' + offset + '-' + loop + '-' + i,
        userId: 'example-player-' + offset,
        displayName: name,
        Guild: 'EXAMPLE',
        Season: '112',
        cluster_code: 'EX',
        tier: 6,
        Name: bossName,
        rarity,
        set,
        loopIndex: loop,
        encounterId: 0,
        damageType: 'Battle',
        completedOn: new Date(time + 200000).toISOString(),
        startedOn: new Date(time).toISOString(),
        maxHp: 24000000,
        remainingHp: 13400000 - i * 590000,
        damageDealt: hit,
        heroDetails: null,
        machineOfWarDetails: null
      }
    })
  )
}

export function reportLaps(name: string) {
  return reportHits(name).map((hit) => ({
    loop: hit.loopIndex,
    bossName: hit.rarity.slice(0, 1) + (hit.set + 1) + ' ' + hit.Name,
    totalDamage: hit.damageDealt,
    avgDamage: hit.damageDealt,
    maxDamage: hit.damageDealt,
    hitCount: 1,
    sweepCount: 0,
    oneShotCount: 0,
    crashCount: 0,
    effAvgDamage: hit.damageDealt,
    isPrime: false,
    startTime: hit.startedOn,
    endTime: hit.completedOn
  }))
}

export async function fetchPlayerStats(
  name: string,
  selectedGuild = 'EXAMPLE'
) {
  const id = reportStory()
  if (!id) throw new Error('Only example player reports are available.')
  if (
    id.endsWith('--interrupted') ||
    (id.endsWith('--lookup') && name === 'Example Lake')
  )
    return { stats: null, context: null, error: 'Example report unavailable' }
  const index = Math.max(0, reportNames.indexOf(name))
  const away = id.endsWith('--namesakes') && selectedGuild === 'OTHER'
  if (id.endsWith('--namesakes'))
    performance.mark('player-example:' + selectedGuild + ':' + name)
  const empty = id.endsWith('--empty')
  const tie = id.endsWith('--measured-tie')
  const hits = empty ? [] : reportHits(name)
  const value = hits.reduce((sum, r) => sum + r.damageDealt, 0)
  const stats: PlayerStats = {
    totalDamage: value,
    avgDamagePerHit: value / (hits.length || 1),
    tokensUsed: hits.length,
    bombsUsed: 0,
    legendaryTokensUsed: hits.filter((r) => r.rarity === 'Legendary').length,
    legendaryBombsUsed: 0,
    kills: 0,
    sweeps: 0,
    oneShots: 0,
    crashes: 0,
    vsClusterAvg: empty || tie || away ? 0 : 6.1 - index * 2,
    vsGuildAvg: empty || tie ? 0 : 8.6 - index * 2,
    ...(tie ? { hasGuildComparison: true, hasClusterComparison: false } : {}),
    ...(away ? { hasGuildComparison: true, hasClusterComparison: true } : {}),
    bossStats: empty
      ? {}
      : Object.fromEntries(
          encounters.map(([boss, rarity, set, , vs], i) => {
            const rows = hits.filter((h) => h.Name === boss)
            const damage = rows.reduce((sum, h) => sum + h.damageDealt, 0)
            return [
              boss + '_' + rarity + '_' + set,
              {
                damage,
                tokens: rows.length,
                totalTokens: rows.length,
                avgDamage: damage / rows.length,
                biggestHit: Math.max(...rows.map((r) => r.damageDealt)),
                vsClusterAvg: tie ? 0 : vs - 2.5 - index * 2,
                vsGuildAvg: tie ? 0 : vs - index * 2,
                ...(tie
                  ? { hasGuildComparison: true, hasClusterComparison: false }
                  : {}),
                crashes: 0,
                sweeps: 0,
                oneShots: 0,
                totalDamageWithSweeps: damage,
                avgDamageWithSweeps: damage / rows.length,
                set,
                rarity,
                encounterId: 0,
                clusterRank: 4 + i + index,
                totalPlayersOnBoss: 68,
                guildRank: 1 + i + index,
                totalPlayersOnBossGuild: 23
              }
            ]
          })
        ),
    primeStats: {},
    historicalTokens: {}
  }
  return {
    error: null,
    stats,
    context: {
      resolvedGuild: away ? 'OTHER' : 'EXAMPLE',
      resolvedGuildName: away ? 'Example League' : 'Example Alliance',
      resolvedClusterCode: id.endsWith('--guild-only') ? '' : 'EX',
      mapping: {
        id: 'example-mapping-' + index,
        player_id: 'example-roster-' + (away ? 'other-' : '') + index,
        user_id: 'example-player-' + index,
        guild_code: away ? 'OTHER' : 'EXAMPLE',
        display_name: name,
        role: id.endsWith('--empty') ? null : 'member',
        is_active: id.endsWith('--empty') ? null : true,
        created_at: '2025-12-08T12:00:00.000Z',
        updated_at: '2026-06-25T12:00:00.000Z',
        primary_boss: id.endsWith('--empty') ? null : 'Magnus',
        secondary_boss: id.endsWith('--empty') ? null : 'Ghazghkull',
        ...(id.endsWith('--preferences')
          ? {
              boss_preferences: {
                main_Magnus: 'preferred',
                main_Mortarion: 'avoid',
                side_Overseer: 'neutral'
              }
            }
          : {}),
        tacticus_share_url: null
      }
    }
  }
}
const result = <T>(data: T) => Promise.resolve({ data, error: null })
const players = reportNames.map((display_name) => ({
  display_name,
  guild_code: 'EXAMPLE'
}))
const guild = {
  guild_code: 'EXAMPLE',
  cluster_code: 'EX',
  display_name: 'Example Alliance',
  guild_tag: 'EX'
}
export function reportTable(id: string, table: string) {
  const namesakes = id.endsWith('--namesakes')
  const directory = namesakes
    ? [...players, { display_name: 'Example Cedar', guild_code: 'OTHER' }]
    : players
  if (table === 'player_mapping')
    return {
      select: () => ({
        in: () => ({ eq: () => result(directory) }),
        eq: () => ({ eq: () => ({ in: () => result([]) }) })
      })
    }
  if (table === 'guild_config')
    return {
      select: () => ({
        eq: () => ({
          eq: () =>
            result(
              namesakes
                ? [
                    guild,
                    {
                      ...guild,
                      guild_code: 'OTHER',
                      display_name: 'Example League',
                      guild_tag: 'LEAGUE'
                    }
                  ]
                : [guild]
            ),
          single: () => result(guild),
          maybeSingle: () => result(guild)
        })
      })
    }
  if (table === 'meta_teams')
    return { select: () => ({ order: () => result([]) }) }
  if (table === 'hero_mappings')
    return { select: () => ({ order: () => result([]) }) }
  if (table === 'player_avatar_frames') return { select: () => result([]) }
  if (table !== 'EOT_GR_data') return
  let rows = id.endsWith('--empty') ? [] : reportNames.flatMap(reportHits)
  if (namesakes)
    rows = rows.concat(
      reportHits('Example Cedar').map((row) => ({
        ...row,
        Guild: 'OTHER',
        userId: 'example-secondary',
        id: 'other-' + row.id
      }))
    )
  const query = {
    select: () => query,
    gt: () => query,
    order: () => query,
    limit: () => query,
    in: (key: keyof (typeof rows)[number], list: unknown[]) => {
      rows = rows.filter((r) => list.includes(r[key]))
      return query
    },
    eq: (key: keyof (typeof rows)[number], v: unknown) => {
      rows = rows.filter((r) => r[key] === v)
      return query
    },
    ilike: (_key: string, v: string) => {
      rows = rows.filter((r) =>
        r.Name.toLowerCase().includes(v.replaceAll('%', '').toLowerCase())
      )
      return query
    },
    range: (start: number, end: number) =>
      Promise.resolve({
        data: rows.slice(start, end + 1),
        count: rows.length,
        error: null
      }),
    then(resolve: (data: unknown) => void) {
      resolve({ data: rows, count: rows.length, error: null })
    }
  }
  return query
}

export function reportRpc(
  id: string,
  name: string,
  args: Record<string, unknown>
) {
  if (name === 'get_guild_player_scores_batch' && id.endsWith('--comparison')) {
    return result(
      [26, 18, 1, -44, -66].map((weighted_vs_guild, index) => ({
        user_id: 'example-roster-' + index,
        season: Array.isArray(args.p_seasons) ? args.p_seasons[0] : '',
        weighted_vs_guild,
        battle_count: 17
      }))
    )
  }
  if (name === 'get_guild_boss_averages_batch' && id.endsWith('--comparison'))
    return result(
      encounters.slice(0, 4).map(([boss_name, rarity, set_num, avg]) => ({
        boss_key: [boss_name, rarity, set_num].join('_'),
        season: Array.isArray(args.p_seasons) ? args.p_seasons[0] : '',
        battle_count: 17,
        total_damage: (avg + 48000) * 17,
        avg_damage: avg + 48000
      }))
    )
  if (
    name === 'get_player_boss_performance' ||
    name === 'get_player_boss_rankings' ||
    name === 'get_guild_boss_averages_batch'
  )
    return result([])
  if (name === 'get_player_damage_by_boss_loop' && id.endsWith('--lap-failure'))
    return Promise.resolve({
      error: { message: 'Example laps unavailable' },
      data: null
    })
  if (name === 'get_player_performance_in_cluster')
    return { maybeSingle: () => result(null) }
  if (name === 'calculate_player_reliability')
    return { single: () => result(null) }
  if (name === 'get_guild_team_roster') {
    if (id.endsWith('--partial'))
      return Promise.resolve({
        data: null,
        error: { message: 'Example roster unavailable' }
      })
    if (id.endsWith('--empty')) return result([])
    const ids = Array.isArray(args.p_unit_ids) ? args.p_unit_ids : []
    return result(
      reportNames.flatMap((player_display_name) =>
        ids.slice(0, 25).map((unit_id, index) => ({
          unit_id,
          player_display_name,
          stars: 8,
          category: [
            'tyranBiovore',
            'deathCrawler',
            'ultraDreadnought',
            'blackForgefiend'
          ].includes(unit_id)
            ? 'mow'
            : 'hero',
          rank_name: index < 4 ? 'Diamond I' : 'Gold II',
          progression_index: 12,
          rarity: 'Legendary',
          xp_level: 48,
          active_ability_level: 45 - index,
          passive_ability_level: 47 - index
        }))
      )
    )
  }
  return undefined
}

export function reportResponse(id: string, url: URL) {
  const path = url.pathname
  const name =
    url.searchParams.get('player') ||
    url.searchParams.get('player_name') ||
    'Example Atlas'
  const offset = Math.max(reportNames.indexOf(name), 0)
  const current = reportHits(name).reduce((sum, h) => sum + h.damageDealt, 0)
  const failed = () =>
    Response.json({ error: 'Example report unavailable' }, { status: 503 })
  if (path === '/api/user/token-alerts')
    return Response.json({ available: false })
  if (path === '/api/guild-tokens')
    return Response.json({
      players: players.map((row) => ({
        ...row,
        tokens_available: 2,
        bombs_available: 1,
        tokens_used: id.endsWith('--empty') ? 0 : 20,
        max_possible: 27,
        burned_tokens: 0,
        token_next_in_seconds: 4200,
        data_source: 'calculated'
      }))
    })
  if (path === '/api/season/timing')
    return Response.json({
      seasonStart: Date.now() - 10 * 86400000,
      seasonEnd: Date.now() + 3 * 86400000
    })
  const partial = id.endsWith('--partial')
  const gaps = id.endsWith('--gaps')
  const numbers = id.endsWith('--empty')
    ? []
    : id.endsWith('--first-season')
      ? [112]
      : gaps
        ? [112, 110, 109, 107, 104]
        : [112, 111, 110, 109, 108, 107, 106, 105]
  const delta = [
    0, -880000, -560000, -2405000, -1710000, -2420000, -3750000, -3120000
  ]
  const values = numbers.map((n, i) => ({
    season: String(n),
    total_damage: current + (delta[i] ?? 0),
    total_attacks: 20,
    avg_damage_per_attack: (current + (delta[i] ?? 0)) / 20,
    bosses_fought: 5,
    best_boss: 'Magnus',
    best_boss_damage:
      (699000 - offset * 9000 + (delta[i] ?? 0) / 20 - 2 * i * 5500) * 4
  }))
  if (path === '/api/player-stats/historical-performance') {
    if (partial) return failed()
    const pairs = (fn: (i: number) => unknown) =>
      Object.fromEntries(numbers.map((n, i) => [n, fn(i)]))
    return Response.json({
      performance: pairs((i) => ({
        vsGuild:
          ([8.6, 2.3, 4.6, -8.1, 0, 5.2, -4.1, 3.2][i] ?? 0) - offset * 2,
        vsCluster: ([6.1, 1.4, 2.9, -9.5, -3, 2, -4.6, 0][i] ?? 0) - offset * 2,
        guildRank: ([3, 6, 5, 11, 8, 4, 7, 6][i] ?? 1) + offset,
        clusterRank: id.endsWith('--guild-only')
          ? undefined
          : ([11, 18, 14, 29, 23, 19, 27, 17][i] ?? 1) + offset,
        totalPlayersInGuild: 24,
        totalPlayersInCluster: id.endsWith('--guild-only') ? 0 : 86,
        guild: 'EXAMPLE',
        hasGuildComparison: !gaps || i !== 1,
        hasClusterComparison: !id.endsWith('--guild-only') && (!gaps || i !== 2)
      })),
      tokens: pairs(() => 20),
      totalDamage: pairs((i) => values[i]?.avg_damage_per_attack),
      reliability: pairs((i) =>
        gaps && i === 2
          ? undefined
          : ([92, 88, 91, 78, 80, 77, 82, 71][i] ?? 92)
      )
    })
  }
  if (path === '/api/meta/player-history') {
    if (id.endsWith('--restricted') || id.endsWith('--comparison'))
      return new Response(null, { status: 403 })
    if (partial) return failed()
    return Response.json({
      player_name: name,
      guild_code: 'EXAMPLE',
      seasons: values,
      boss_breakdown: values.flatMap((v, i) =>
        encounters.map(([boss_type, , , avg], j) => {
          const hit =
            avg +
            24000 -
            offset * 9000 +
            (delta[i] ?? 0) / 20 +
            (j - 2) * i * 5500
          return {
            season: v.season,
            boss_type,
            avg_damage: hit,
            total_damage: hit * 4,
            total_attacks: 4,
            best_damage: hit + 72000
          }
        })
      ),
      trends: damageHistoryTrends(values)
    })
  }
  return failed()
}
