import type { ClusterBossMatrixRow } from '@/app/lib/data/cluster-boss-matrix'

export const clusterGuilds = [
  'Vanguard',
  'Iron Guard',
  'Third Cohort',
  'Meridian',
  'Northwind',
  'Exemplars of the Silver Citadel',
  'Beacon Fleet',
  'Night Watch'
].map((display_name, i) => ({
  guild_code: i ? 'SAMPLE' + i : 'EXAMPLE',
  display_name,
  guild_tag: 'EX' + i
}))

const bosses = [
  'Magnus',
  'Mortarion',
  'Riptide',
  'Avatar of Khaine',
  'Ghazghkull',
  'Lion',
  'Rogal Dorn'
]
export const bossRows: ClusterBossMatrixRow[] = clusterGuilds.flatMap(
  ({ guild_code }, g) =>
    [0, 1, 2].flatMap((loop_index) =>
      bosses.flatMap((boss_name, b) => {
        const last = loop_index === 2
        if (last && b > 8 - g) return []
        const killed = !last || b < 8 - g
        const tokens =
          last && b === 0 && g === 7 ? 0 : killed ? 12 + g * 2 + b : 3
        const average =
          b === 0 && g === 1
            ? 682000
            : 682000 - g * 28000 - b * 31000 + loop_index * 1200
        const finisher_tokens = killed && tokens > 0 ? 1 : 0
        const current = {
          guild_code,
          boss_name,
          rarity: b < 5 ? 'Legendary' : 'Mythic',
          set: b < 5 ? b : b - 5,
          encounter_id: 0,
          loop_index,
          tokens,
          total_damage:
            (tokens - finisher_tokens) * average + finisher_tokens * 8000,
          finisher_tokens,
          finisher_damage: finisher_tokens * 8000,
          killed
        }
        return [
          current,
          {
            ...current,
            boss_name: 'Prime',
            encounter_id: 1,
            tokens: 2 + g,
            total_damage: 360000 + g * 10000,
            finisher_tokens: 1,
            finisher_damage: 18000,
            killed: true
          }
        ]
      })
    )
)
const battles = bossRows
  .flatMap((row, index) =>
    Array.from({ length: row.tokens + 1 }, (_, hit) => {
      const bomb = hit === row.tokens
      const last = hit === row.tokens - 1
      const unit = hit % 11
      const time = new Date(
        Date.UTC(2026, 6, 7 + row.loop_index, 12, index % 60, hit)
      ).toISOString()
      return {
        id: 'sample-' + index + '-' + hit,
        cluster_code: 'EX',
        Guild: row.guild_code,
        Season: '112',
        userId: row.guild_code + '-example-' + unit,
        displayName: 'Example ' + (unit + 1),
        damageDealt: bomb
          ? 5000
          : Math.round(
              last && row.finisher_tokens
                ? row.finisher_damage
                : (row.total_damage - row.finisher_damage) /
                    Math.max(1, row.tokens - row.finisher_tokens)
            ),
        damageType: bomb ? 'Bomb' : 'Battle',
        Name: row.boss_name,
        tier: row.rarity === 'Mythic' ? 6 : 5,
        set: row.set,
        rarity: row.rarity,
        encounterId: row.encounter_id,
        loopIndex: row.loop_index,
        remainingHp: row.killed && (last || !row.tokens) ? 0 : 680000,
        maxHp: 5600000,
        timestamp: time,
        startedOn: time,
        completedOn: time,
        heroDetails: null,
        machineOfWarDetails: null
      }
    })
  )
  .reverse()

export const clusterScene = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-cluster-analytics--')
    ? (id.split('--').at(-1) ?? '')
    : ''
}
const failed = new Set<string>()
export const startClusterStory = () => {
  failed.clear()
}
const failOnce = (scene: string, key: string) => {
  if (scene !== key || failed.has(key)) return false
  failed.add(key)
  return true
}

const result = <T>(data: T, bad = false) =>
  Promise.resolve({
    data: bad ? null : data,
    error: bad ? { message: 'Example unavailable' } : null
  })
export function clusterReportRpc(scene: string, name: string) {
  const guilds = scene === 'single' ? clusterGuilds.slice(0, 1) : clusterGuilds
  switch (name) {
    case 'get_cluster_boss_matrix':
      return result(
        scene === 'empty'
          ? []
          : bossRows.filter(
              (row) => scene !== 'single' || row.guild_code === 'EXAMPLE'
            ),
        failOnce(scene, 'matrix-retry')
      )
    case 'get_leader_analytics_guilds':
      return result(guilds)
    case 'get_leader_analytics_player_mappings':
      return result(
        guilds.flatMap(({ guild_code }, i) =>
          Array.from({ length: 21 - i }, (_, j) => ({
            guild_code,
            user_id: guild_code + '-user-' + j
          }))
        )
      )
    case 'get_cluster_api_key_coverage':
      return result(
        guilds.map(({ guild_code }, i) => ({
          guild_code,
          total_players: 30,
          players_with_api_key: 29 - i * 4,
          active_players: 29 - i,
          coverage_percentage: 100 - i * 13,
          guild_api_status: i === 5 ? 'not_configured' : 'configured'
        })),
        scene === 'partial'
      )
    case 'get_veteran_counts_by_guild':
      return result(
        guilds.map(({ guild_code }, i) => ({
          guild_code,
          veteran_count: 19 - i
        }))
      )
    case 'get_player_boss_performance':
      return result([])
    default:
      return null
  }
}

export function clusterReportTable(scene: string, table: string) {
  if (table === 'guild_config')
    return {
      select: () => ({
        in: () => result(clusterGuilds),
        eq: () => ({
          maybeSingle: () => result(clusterGuilds[0]),
          single: () => result(clusterGuilds[0])
        })
      })
    }
  if (table === 'meta_teams')
    return { select: () => ({ order: () => result([]) }) }
  if (table !== 'EOT_GR_data') return null
  let rows =
    scene === 'empty'
      ? []
      : battles.filter((row) => scene !== 'single' || row.Guild === 'EXAMPLE')
  let fields = ''
  let page: [number, number] | null = null
  const chain = {
    select(selection: string) {
      fields = selection
      return chain
    },
    eq(key: keyof (typeof battles)[number], value: unknown) {
      rows = rows.filter((row) => row[key] === value)
      return chain
    },
    ilike(key: keyof (typeof battles)[number], value: string) {
      rows = rows.filter((row) =>
        String(row[key])
          .toLowerCase()
          .includes(value.replaceAll('%', '').toLowerCase())
      )
      return chain
    },
    range(first: number, last: number) {
      page = [first, last]
      return chain
    },
    order: () => chain,
    abortSignal: () => chain,
    then(done: (value: unknown) => unknown) {
      const fail = fields.includes('userId') && failOnce(scene, 'retry')
      return Promise.resolve({
        data: fail ? null : page ? rows.slice(page[0], page[1] + 1) : rows,
        count: rows.length,
        error: fail ? { message: 'Example interrupted' } : null
      }).then(done)
    }
  }
  return chain
}
