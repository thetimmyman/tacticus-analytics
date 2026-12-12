import { reportNames } from './player-reports'
import type {
  TokenPerformanceData,
  TokenPerformanceEntry
} from '@/app/lib/boss-assignments/token-performance-types'

export const performanceStory = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-member-performance--') ? id : ''
}

const members = reportNames.map((display_name, i) => ({
  display_name,
  player_id: 'example-player-' + i,
  is_active: i !== 5,
  is_current: i !== 5
}))
const bosses = [
  ['Magnus', 'Mythic', 2, 0],
  ['Mortarion', 'Mythic', 1, 0],
  ['Avatar of Khaine', 'Legendary', 5, 0],
  ['Ghazghkull', 'Legendary', 4, 0],
  ['Szarekh', 'Legendary', 3, 0],
  ['Mortarion', 'Mythic', 1, 1],
  ['Szarekh', 'Legendary', 3, 2]
] as const
const slots = bosses.map(([boss_type, rarity, set, encounter_id], i) => ({
  boss_type,
  boss_name: boss_type,
  rarity,
  set,
  encounter_id,
  average: 650000 - 65000 * i,
  key: boss_type + '__' + rarity + '__' + set + '__' + encounter_id
}))

const playerResults = members.flatMap(({ display_name, player_id }, i) =>
  slots.map(({ boss_type, rarity, set, encounter_id, average }, j) => {
    const percentage = 34 - 5.5 * i + ((i * 7 + 5 * j) % 23) - 11
    const player_avg = Math.round(average * (1 + percentage / 100))
    return {
      user_id: player_id,
      display_name,
      player_avg,
      guild_avg: average,
      cluster_avg: Math.round(average * 1.09),
      boss_name: boss_type,
      vs_guild_pct: percentage,
      vs_cluster_pct: (player_avg / (average * 1.09) - 1) * 100,
      battle_count: 1 + ((i + j) % 5),
      encounter_id,
      tier: j < 2 ? 5 : 4,
      rarity,
      set: set - 1
    }
  })
)
const result = (data: unknown) => Promise.resolve({ data, error: null })
export function performanceTable(table: string) {
  if (table === 'player_mapping')
    return { select: () => ({ eq: () => result(members) }) }
  if (table === 'guild_config')
    return {
      select: () => ({ eq: () => ({ maybeSingle: () => result(null) }) })
    }
  return null
}
export function performanceRpc(
  id: string,
  name: string,
  args: Record<string, unknown>
) {
  const active = Array.isArray(args.p_rarities) ? args.p_rarities : null
  const data = id.endsWith('--empty')
    ? []
    : playerResults.filter((row) => !active || active.includes(row.rarity))
  const stats = members.map(({ player_id, display_name }, i) => ({
    player_id,
    display_name,
    tokens_possible: 42,
    tokens_spent: 41 - (i % 12),
    ratio_spent: (41 - (i % 12)) / 42
  }))
  if (name === 'get_player_boss_performance')
    return result(data.filter((row) => !row.encounter_id))
  if (name === 'get_player_prime_performance')
    return result(data.filter((row) => row.encounter_id))
  if (name === 'get_player_performance_summary') {
    if (id.endsWith('--unavailable'))
      return Promise.resolve({
        data: null,
        error: { message: 'Example read failed' }
      })
    return result(
      members.flatMap(({ display_name, player_id: user_id }) => {
        const rows = data.filter((r) => r.user_id === user_id)
        if (!rows.length) return []
        const mains = rows.filter((row) => row.encounter_id === 0)
        const sum = (items: typeof rows) =>
          items.reduce((total, row) => total + row.battle_count, 0)
        const avg = (
          items: typeof rows,
          field: 'vs_cluster_pct' | 'vs_guild_pct'
        ) =>
          items.reduce(
            (total, row) => total + row[field] * row.battle_count,
            0
          ) / Math.max(sum(items), 1)
        return [
          {
            user_id,
            display_name,
            avg_vs_guild: avg(rows, 'vs_guild_pct'),
            avg_vs_cluster: avg(rows, 'vs_cluster_pct'),
            avg_vs_guild_boss_only: avg(mains, 'vs_guild_pct'),
            avg_vs_cluster_boss_only: avg(mains, 'vs_cluster_pct'),
            bosses_played: mains.length,
            primes_played: rows.length - mains.length,
            boss_hits: sum(mains),
            prime_hits: sum(rows) - sum(mains),
            total_battles: sum(rows)
          }
        ]
      })
    )
  }
  if (name === 'get_guild_vs_cluster_boss_performance')
    return result(
      slots
        .filter((s) => !active || active.includes(s.rarity))
        .map((s, i) => ({
          boss_name: s.boss_type,
          encounter_type: s.encounter_id ? 'Prime' : 'Boss',
          set: s.set - 1,
          rarity: s.rarity,
          guild_avg_damage: s.average,
          cluster_avg_damage: Math.round(s.average / (1 + (i - 2) * 0.07)),
          vs_cluster_percent: (i - 2) * 7
        }))
    )
  if (name === 'get_season_token_stats')
    return result(
      id.endsWith('--estimated')
        ? []
        : ['guild', 'cluster'].map((context) => ({
            context,
            season: args.p_season,
            guild_code: 'EXAMPLE',
            cluster_code: 'EX',
            players: stats
          }))
    )
  if (name === 'get_token_usage_for_guild')
    return result(
      stats.map((row, i) => ({
        ...row,
        tokens_used: row.tokens_spent,
        tokens_available: i % 4,
        token_next_in_seconds: 10800,
        burned_tokens: i % 3,
        time_over_cap_seconds: 8000 * (i % 7)
      }))
    )
  return null
}

export function exampleTokenResults(
  params: URLSearchParams
): TokenPerformanceData {
  const rarities = params.get('rarities')?.split(',')
  const selected = slots.filter(
    (s) =>
      (!rarities || rarities.includes(s.rarity)) &&
      (s.encounter_id === 0 || params.get('include_primes') === 'true')
  )
  if (!selected.length) return {}
  return Object.fromEntries(
    members.map(({ player_id: playerId, display_name: displayName }, i) => [
      playerId,
      Object.fromEntries(
        selected.map((s, j) => {
          const target =
            i === 12 || j === 4
              ? null
              : Math.max(0, (139 - i * 5 - ((i * 2 + j * 3) % 17)) / 100)
          const perLoop = Object.fromEntries(
            [0, 1, 2].map((loopIndex) => {
              const score =
                target == null ? null : target + (loopIndex - 1) * 0.05
              return [
                loopIndex,
                {
                  loopIndex,
                  score,
                  tokensSpent: 1,
                  actualDamage: Math.round(s.average * (score ?? 0.8))
                }
              ]
            })
          )
          return [
            (s.encounter_id ? 'Prime' + s.encounter_id : s.boss_type) +
              '_' +
              s.rarity[0] +
              s.set,
            {
              playerId,
              displayName,
              encounterId: s.encounter_id,
              score: target,
              tier: target == null ? 'insufficient' : 'officer_target',
              tokensSpent: 3,
              expectedTokens: target == null ? null : 21 + j,
              actualDamage: Math.round(3 * s.average * (target ?? 0.8)),
              expectedDamage: target == null ? null : 3 * s.average,
              perLoop
            } satisfies TokenPerformanceEntry
          ]
        })
      )
    ])
  )
}
export function performanceRead(url: URL) {
  const { pathname: path, searchParams: params } = url
  const id = performanceStory()
  if (path.endsWith('/five-season-averages'))
    return Response.json(
      id.endsWith('--history-gap') || id.endsWith('--empty')
        ? []
        : playerResults.map((row) => ({
            ...row,
            player_id: row.user_id,
            player_name: row.display_name,
            Season: '111',
            is_current_member: true,
            vs_guild_pct: row.vs_guild_pct - 7
          }))
    )
  if (path.endsWith('/token-performance'))
    return id.endsWith('--target-error')
      ? new Response(null, { status: 503 })
      : Response.json(id.endsWith('--empty') ? {} : exampleTokenResults(params))
  if (path.endsWith('/guild-tokens'))
    return Response.json({
      players: members.map((m, i) => ({
        ...m,
        tokens_available: i % 4,
        token_next_in_seconds: 12600
      }))
    })
  if (path.endsWith('/schedule'))
    return Response.json({
      current: { config_id: 'example', season_number: 112, slots },
      upcoming: { config_id: 'next', season_number: 113, slots: [] },
      all: { slots, config_ids: ['example'] }
    })
  if (path.endsWith('/rotation-stats'))
    return Response.json({
      stats: Object.fromEntries(
        slots.map((s, i) => [
          s.key,
          {
            bossHp: (20 + i) * s.average,
            avgDamagePerHit: s.average,
            avgTokensPerLoop: 21 + i,
            tokensLastLoop: 18 + i
          }
        ])
      )
    })
  if (path.endsWith('/target-tokens'))
    return Response.json({
      rows: slots.slice(0, 4).map((s, i) => ({
        ...s,
        boss_name: s.boss_type,
        target_tokens: 21 + i,
        source: 'officer_manual',
        skip: false,
        seeded_from_seasons: null,
        notes: null
      }))
    })
  return new Response(null, { status: 503 })
}
