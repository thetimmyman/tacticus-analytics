import { reportNames } from './player-reports'
import type { GuildTrendsRow } from '@/app/lib/calculations/experimental/guild-trends'
import type { GuildVsClusterBossRow } from '@/app/lib/calculations/experimental/guild-vs-cluster'

export const trendsScene = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-guild-trends--') ? id : ''
}
const damage = [
  98212719, 116343021, 106872300, 123420734, 128656440, 141173042, 136242892,
  152986312, 167804304, 182481403
]
const change = [-16.4, -14.1, -4.2, 0, 7.8, 5.8, -2.1, 17.9, 14.4, 18.5]
export const trends: GuildTrendsRow[] = damage.map((total_damage, i) => {
  const active_players = i === 9 ? 28 : i === 8 ? 29 : 24 + (i % 6)
  return {
    season: String(103 + i),
    total_damage,
    total_battles: i === 9 ? 673 : i === 8 ? 696 : 636 - (i % 3) * 14 + i * 6,
    max_hit: 624340 + i * 31722,
    boss_kills: 7 + i,
    active_players,
    guild_member_count: 30,
    participation_rate: Math.round((active_players / 30) * 1000) / 10,
    avg_damage_per_token: Math.round(total_damage / (301 + i * 9)),
    vs_cluster_percent: change[i] ?? null,
    guild_rank_in_cluster: [8, 8, 6, 5, 4, 4, 5, 2, 3, 2][i] ?? null,
    total_guilds_in_cluster: 9,
    reliability_score:
      [60, 59, 73.2, 64.5, 61, 71, 74.7, 82.1, 77.2, 79.5][i] ?? null
  }
})
const line = [
  ['Mortarion', 'Mythic', 1, 386152, -22.8],
  ['Magnus', 'Mythic', 0, 575900, 48.9],
  ['Mortarion', 'Legendary', 3, 573011, 3.5],
  ['Avatar of Khaine', 'Legendary', 2, 681440, -10.5],
  ['Szarekh', 'Legendary', 1, 465321, 0],
  ['HiveTyrant', 'Legendary', 0, 533710, 18.4],
  ['Ghazghkull', 'Mythic', 2, 421132, null]
] as const
export const clusterBosses: GuildVsClusterBossRow[] = line.map(
  ([boss_name, rarity, set, guild_avg_damage, vs_cluster_percent]) => ({
    boss_name,
    rarity,
    set,
    guild_avg_damage,
    cluster_avg_damage:
      vs_cluster_percent === null
        ? null
        : Math.round(guild_avg_damage / (1 + vs_cluster_percent / 100)),
    vs_cluster_percent,
    encounter_type: 'Boss'
  })
)
const people = reportNames.map((display_name, i) => ({
  display_name,
  player_id: 'example-pilot-' + i,
  is_current: i < 12
}))
const ok = (data: unknown) => Promise.resolve({ data, error: null })
const failed = () =>
  Promise.resolve({ error: new Error('Example read unavailable'), data: null })
export function trendsTable(table: string) {
  if (table === 'player_mapping')
    return { select: () => ({ eq: () => ok(people) }) }
  return null
}

const scores = (seasons: string[]) =>
  people.flatMap(({ player_id: user_id }, i) =>
    seasons.flatMap((season) => {
      const n = Number(season) - 100
      if ((n + i) % 9 === 0 || (i === 7 && n === 11) || (i === 12 && n > 9))
        return []
      return [
        {
          season,
          user_id,
          weighted_vs_guild:
            i === 4 && n === 11
              ? 0
              : Math.round(
                  (16 - i * 2.5 + Math.sin((i + 1) * n * 0.7) * 20) * 10
                ) / 10,
          battle_count: 18 + (i % 8)
        }
      ]
    })
  )
export function trendsRpc(
  id: string,
  name: string,
  args: Record<string, unknown>
) {
  const seasons = Array.isArray(args.p_seasons)
    ? args.p_seasons.map(String)
    : []
  if (name === 'get_guild_trends_batch')
    return id.endsWith('--unavailable') ? failed() : ok(trends)
  if (name === 'get_guild_vs_cluster_boss_performance')
    return id.endsWith('--comparison-error') ? failed() : ok(clusterBosses)
  if (name === 'get_guild_player_scores_batch')
    return id.endsWith('--rankings-error') ? failed() : ok(scores(seasons))
  if (name === 'get_season_token_stats_batch')
    return ok(
      scores(seasons).map((row) => ({
        ...row,
        tokens_spent: row.battle_count,
        tokens_possible: 28
      }))
    )
  return null
}
export function trendsRead(url: URL) {
  if (url.pathname.endsWith('/guild-trends/target-scores-batch')) {
    if (trendsScene().endsWith('--target-error'))
      return new Response(null, { status: 503 })
    const seasons = url.searchParams.get('seasons')?.split(',') ?? []
    return Response.json({
      rows: scores(seasons).map((row) => ({
        ...row,
        weighted_score: 1.05 + row.weighted_vs_guild / 100
      }))
    })
  }
  return new Response(null, { status: 404 })
}
