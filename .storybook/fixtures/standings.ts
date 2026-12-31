import type {
  ClusterLeaderboardRow,
  HistoricalRankingRow
} from '@/app/lib/calculations/experimental/cluster-overall-leaderboard'
import type { SeasonTokenStats } from '@tacticus/app-core/tokens.types'
import { exampleTeam } from './officer-review'

const names = [
  'Atlas',
  'Cedar',
  'Juniper',
  'Forge',
  'Vanguard with a long display name',
  'Kite',
  'Slate',
  'Storm',
  'Lake',
  'Peak',
  'Cliff',
  'Spring',
  'Grove',
  'October',
  'Ember',
  'Isle',
  'Breeze',
  'Orchid',
  'Winter',
  'Cloud',
  'Meadow',
  'Steel',
  'Quartz',
  'Moon',
  'Brook',
  'Rose',
  'Lantern',
  'Sail',
  'Aurora',
  'Comet',
  'Pine',
  'River'
]
const players: ClusterLeaderboardRow[] = names.map((name, i) => ({
  stable_key: 'example-player-' + i,
  user_id: 'example-player-' + i,
  display_name: 'Example ' + name,
  guild: i % 3 === 1 ? 'TEAM' : 'EXAMPLE',
  total_damage: (32 - i) * 640200,
  battle_count: 16 + (i % 5),
  avg_damage: Math.round(((32 - i) * 640200) / (16 + (i % 5))),
  bombs_used: 12 - (i % 6),
  bosses_killed: i % 4,
  all_battle_count: 19 + (i % 5),
  all_bosses_killed: 1 + (i % 4),
  percent_vs_cluster: i === 31 ? null : 28.5 - i * 2.1,
  current_rank: i === 31 ? null : i + 1
}))
const history: HistoricalRankingRow[] = players.flatMap((p, i) =>
  [5, 2, 8, 1, 3].flatMap((offset, idx) => {
    if (i === 30 || (i === 1 && idx === 2)) return []
    return [
      {
        season: String(107 + idx),
        stable_key: p.stable_key,
        display_name: p.display_name,
        guild: p.guild,
        percent_vs_cluster: null,
        season_rank: ((i + offset) % players.length) + 1
      }
    ]
  })
)
export const exampleGuilds = [
  { guild_code: 'EXAMPLE', display_name: 'Example Alliance', guild_tag: 'EX' },
  { guild_code: 'TEAM', display_name: 'Example League', guild_tag: 'EL' }
]
const tokens: SeasonTokenStats = {
  context: 'cluster',
  cluster_code: 'EX',
  guild_code: 'EXAMPLE',
  season: 112,
  players: players.map((p, i) => ({
    display_name: p.display_name,
    player_id: p.user_id,
    tokens_spent: 19 + (i % 5),
    tokens_possible: 24
  }))
}
const heroes = exampleTeam.map((row) => ({
  ...row,
  unit_id: row.web_icon_url.split('/').pop()!.split('.')[0]
}))
const stages = [
  { Name: 'Magnus', set: 1, rarity: 'Mythic', encounterId: 0 },
  { Name: 'Mortarion', set: 1, rarity: 'Mythic', encounterId: 1 },
  { Name: 'Avatar of Khaine', set: 0, rarity: 'Mythic', encounterId: 0 },
  { Name: 'Ghazghkull', set: 3, rarity: 'Legendary', encounterId: 0 },
  { Name: 'Screamer-Killer', set: 0, rarity: 'Legendary', encounterId: 0 }
]
const catalog = stages.flatMap((stage, i) =>
  Array.from({ length: 6 - i }, (_, j) => ({
    ...stage,
    tier: 7,
    Guild: 'EXAMPLE',
    Season: '112',
    cluster_code: 'EX',
    damageDealt: 850000 - i * 15000,
    damageType: 'Battle',
    loopIndex: i === 4 ? 0 : j + 1
  }))
)
const sampleBattles = (boss: string) =>
  players
    .slice(0, 22)
    .flatMap((p, i) =>
      [0, 1, 2].map((j) => ({
        displayName: p.display_name,
        userId: p.user_id,
        Guild: p.guild,
        damageDealt:
          (boss === 'Magnus' ? 912500 : 764000) -
          i * 22500 -
          (3 - (i % 4)) * 73000 * j +
          (j === 0 ? 0 : 11000),
        completedOn: new Date(Date.UTC(2030, 0, 7 - j, 19, i)).toISOString(),
        remainingHp: 8450000,
        maxHp: 10000000,
        heroDetails: JSON.stringify(
          heroes
            .filter((_, idx) => idx !== (i % 2 ? 0 : 5))
            .map((hero) => ({ unitId: hero.unit_id }))
        ),
        machineOfWarDetails: null,
        tier: 7,
        loopIndex: 3 - j
      }))
    )
    .sort((a, b) => b.damageDealt - a.damageDealt)
function result<T>(data: T, fail = false) {
  return Promise.resolve(
    fail
      ? { data: null, error: { message: 'Example unavailable' } }
      : { data, error: null }
  )
}
export function standingRpc(id: string, name: string) {
  if (name === 'get_cluster_overall_leaderboard')
    return result(
      id.endsWith('--empty') ? [] : players,
      id.endsWith('--unavailable')
    )
  if (name === 'get_cluster_historical_rankings')
    return result(history, id.endsWith('--partial'))
  if (name === 'get_season_token_stats')
    return result([tokens], id.endsWith('--partial'))
  return undefined
}
export function standingTable(id: string, table: string) {
  if (table === 'guild_config')
    return {
      select: () => ({
        eq: () => ({ maybeSingle: () => result(exampleGuilds[0]) }),
        in: () => result(exampleGuilds)
      })
    }
  if (table === 'hero_mappings')
    return { select: () => ({ order: () => result(heroes) }) }
  if (table === 'meta_teams')
    return {
      select: () => ({
        order: () =>
          result(
            id.endsWith('--uncategorized')
              ? []
              : [
                  {
                    team_name: 'Example team',
                    trigger_heroes: ['Eldryon'],
                    match_type: 'any'
                  }
                ]
          )
      })
    }
  if (table !== 'EOT_GR_data') return
  return {
    select: (columns: string) => {
      let name = ''
      const query = {
        eq(field: string, value: string) {
          if (field === 'Name') name = value
          return query
        },
        order: () => query,
        gt: () => query,
        limit: () => query,
        not: () => query,
        then(
          resolve: (value: unknown) => void,
          reject: (reason: unknown) => void
        ) {
          if (columns.startsWith('Name, tier'))
            return result(
              id.endsWith('--empty') ? [] : catalog,
              id.endsWith('--unavailable')
            ).then(resolve, reject)
          const failed = name === 'Mortarion' && id.endsWith('--boss-failure')
          const missing =
            columns.includes('remainingHp') && id.endsWith('--partial')
          return result(sampleBattles(name), failed || missing).then(
            resolve,
            reject
          )
        }
      }
      return query
    }
  }
}
