import { buildBoxWhiskerStats } from '@/app/components/boss-performance/boxWhiskerUtils'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'

export function bossScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-boss-performance--')
    ? id.slice('ui-boss-performance--'.length)
    : ''
}

const levels = [
  ['Common', 0, 'TervigonGorgon'],
  ['Rare', 1, 'HiveTyrantKronos'],
  ['Epic', 2, 'Ghazghkull'],
  ['Legendary', 0, 'Mortarion'],
  ['Legendary', 1, 'RogalDorn'],
  ['Legendary', 2, 'BelisariusRW'],
  ['Legendary', 3, 'SilentKing'],
  ['Legendary', 4, 'Magnus'],
  ['Mythic', 0, 'Mortarion'],
  ['Mythic', 1, 'Riptide'],
  ['Mythic', 2, 'Lion'],
  ['Mythic', 3, 'ExampleWardenOfTheDistantFrontierWithAVeryLongName']
] as const

function sample(rarity: string, set: number, type: string, index: number) {
  const code = rarity[0]! + (set + 1)
  const names = [
    'Example Atlas',
    'Example Cedar',
    'Example Forge',
    'Example Scout With A Really Long Name',
    ...Array.from(
      { length: 20 },
      (_, n) => 'Example Pilot ' + String(n + 1).padStart(2, '0')
    )
  ]
  const base = 30000 + index * 6200
  const count = code === 'L3' ? 24 : 6
  const laps = index < 5 ? [0] : [0, 1, 2, 4]
  const record = (
    hero: number,
    loopIndex: number,
    encounterId: number,
    damageDealt: number,
    remainingHp = 750000,
    damageType = 'Battle'
  ) => {
    const Name =
      encounterId === 1
        ? 'Example Sentinel'
        : encounterId === 2
          ? 'Example Watcher'
          : getBossDisplayName(type)
    const completedOn = new Date(
      Date.UTC(2030, 1, 2 + loopIndex, index, hero * 2, encounterId)
    ).toISOString()
    return {
      code,
      rarity,
      set,
      type,
      Name,
      Guild: 'EXAMPLE',
      Season: '112',
      cluster_code: 'EXAMPLE-GROUP',
      displayName: names[hero]!,
      loopIndex,
      encounterId,
      damageDealt,
      maxHp: 1200000,
      remainingHp,
      completedOn,
      startedOn: completedOn,
      damageType,
      tier: 1
    }
  }
  return laps
    .flatMap((lap) =>
      names.slice(0, count).flatMap((_, i) => {
        const score =
          base - Math.max(0, i - 1) * 920 + [9000, 17000, 4000, 0, 12000][lap]!
        const main =
          code === 'M3' ? [] : [record(i, lap, 0, code === 'M2' ? 0 : score)]
        const prime =
          code === 'M2' || index < 3
            ? []
            : [
                record(
                  i,
                  lap,
                  1,
                  code === 'L3'
                    ? Math.round(
                        score *
                          (lap === 0
                            ? 0.23
                            : lap === 4
                              ? 0.21
                              : lap === 2
                                ? 0.82
                                : 0.4)
                      )
                    : score / 2
                ),
                ...(i % 2 === 0
                  ? [
                      record(
                        i,
                        lap,
                        2,
                        code === 'L3'
                          ? Math.round(13500 + score / 12 + lap * 700)
                          : score * 0.3
                      )
                    ]
                  : [])
              ]
        return [...main, ...prime]
      })
    )
    .concat(
      code !== 'L3'
        ? []
        : [
            record(2, 4, 0, 950, 0),
            record(5, 4, 0, 0),
            record(9, 4, 1, 0),
            record(11, 4, 0, 2400, 220000, 'Bomb')
          ]
    )
}

const rows = levels
  .flatMap(([rarity, set, type], i) => sample(rarity, set, type, i))
  .map((row, i) => ({ ...row, id: i + 1 }))
type Hit = (typeof rows)[number]
const hits = (rows: Hit[]) => rows.map((row) => row.damageDealt)
const total = (rows: Hit[]) =>
  rows.reduce((sum, row) => sum + row.damageDealt, 0)
const average = (rows: Hit[]) => (rows.length ? total(rows) / rows.length : 0)
function players(rows: Hit[], spent: Hit[] = rows) {
  return Array.from(new Set(rows.map((hit) => hit.displayName)))
    .map((displayName) => {
      const scored = rows.filter((hit) => hit.displayName === displayName)
      return {
        displayName,
        avgDamage: average(scored),
        totalDamage: total(scored),
        maxHit: Math.max(...hits(scored)),
        tokenCount: spent.filter((hit) => hit.displayName === displayName)
          .length,
        efficiency: average(scored)
      }
    })
    .sort((a, b) => b.avgDamage - a.avgDamage)
}

function overview(level: string) {
  const battles = rows.filter(
    (row) => row.code === level && row.damageType === 'Battle'
  )
  const tokens = battles.filter((row) => !row.encounterId)
  const spent = battles.filter((row) => row.encounterId)
  const scored = tokens.filter((row) => row.damageDealt && row.remainingHp)
  const primes = spent.filter((row) => row.damageDealt)
  const playerStats = players(scored, tokens)
  const leader = [...playerStats].sort(
    (a, b) => b.totalDamage - a.totalDamage
  )[0]
  const best = [...scored].sort((a, b) => b.damageDealt - a.damageDealt)[0]
  const names = Array.from(new Set(primes.map((hit) => hit.Name)))
  const lapTrends = Array.from(new Set(scored.map((hit) => hit.loopIndex))).map(
    (index) => ({
      lap: index + 1,
      avgDamage: average(scored.filter((hit) => hit.loopIndex === index)),
      tokenCount: tokens.filter((hit) => hit.loopIndex === index).length
    })
  )
  return {
    bossType: tokens[0]?.type ?? 'Unknown',
    bossName: tokens[0]?.Name ?? 'Boss ' + level,
    hasCluster: true,
    hasPrimeData: primes.length > 0,
    playerStats,
    lapTrends,
    topStats: {
      topTotalDamagePlayer: leader?.displayName,
      topTotalDamage: leader?.totalDamage,
      biggestHitPlayer: best?.displayName,
      biggestHit: best?.damageDealt,
      totalBossTokens: tokens.length,
      totalPrimeTokens: spent.length,
      overallAvgDamage: average(scored)
    },
    mainDistribution: buildBoxWhiskerStats(
      tokens[0]?.Name ?? level,
      hits(scored)
    ),
    primeStats: players(primes, spent)
      .sort((a, b) => b.tokenCount - a.tokenCount)
      .slice(0, 30),
    primeBossStats: names.map((bossName) => ({
      bossName,
      playerStats: players(primes.filter((hit) => hit.Name === bossName)).slice(
        0,
        20
      )
    })),
    primeDistributions: names.map((name) =>
      buildBoxWhiskerStats(
        name,
        hits(primes.filter((hit) => hit.Name === name))
      )
    )
  }
}

let detailAttempts = 0
let listAttempts = 0
let reportAttempts = 0
export function resetBossReport() {
  detailAttempts = listAttempts = reportAttempts = 0
}
const unavailable = { message: 'Example connection interrupted' }

export function bossRpc(name: string, params: Record<string, unknown>) {
  if (name === 'get_boss_performance_overview') {
    const level = String(params.p_level)
    const scene = bossScene()
    return (async () => {
      if (scene === 'slow' && level === 'L4')
        await new Promise((resolve) => setTimeout(resolve, 1800))
      if (scene === 'retry-report' && ++reportAttempts <= 2)
        return { error: unavailable, data: null }
      return { data: scene === 'missing' ? null : overview(level), error: null }
    })()
  }
  return undefined
}

export function bossTable(table: string) {
  if (table === 'guild_config') {
    const query = {
      select: () => query,
      eq: () => query,
      single: async () => ({
        data: { cluster_code: 'EXAMPLE-GROUP' },
        error: null
      })
    }
    return query
  }
  if (table === 'meta_teams') {
    const query = {
      select: () => query,
      order: async () => ({ data: [], error: null })
    }
    return query
  }
  if (table !== 'EOT_GR_data') return
  const scene = bossScene()
  let data = scene === 'empty' ? [] : rows.slice()
  let failed = false
  const result = () => ({
    data,
    error:
      failed || (scene === 'retry-stages' && ++listAttempts <= 2)
        ? unavailable
        : null,
    count: data.length
  })
  const query = {
    select(columns: string) {
      if (columns.includes('damageDealt')) {
        detailAttempts++
        if (scene === 'mismatch' && detailAttempts === 1) data = []
        if (scene === 'retry-trends' && detailAttempts <= 2) failed = true
      }
      return query
    },
    eq(key: keyof Hit, value: unknown) {
      data = data.filter((row) => row[key] === value)
      return query
    },
    gt(key: keyof Hit, value: number) {
      data = data.filter((row) => Number(row[key]) > value)
      return query
    },
    order(key: keyof Hit, options?: { ascending: boolean }) {
      const sign = options?.ascending === false ? -1 : 1
      data.sort(
        (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * sign
      )
      return query
    },
    range: async (start: number, end: number) => ({
      ...result(),
      data: data.slice(start, end + 1)
    }),
    then: (resolve: (value: ReturnType<typeof result>) => unknown) =>
      resolve(result())
  }
  return query
}

export function exampleTargets(level: string) {
  const scored = rows.filter(
    (row) =>
      row.code === level &&
      row.damageType === 'Battle' &&
      row.damageDealt > 0 &&
      row.remainingHp > 0
  )
  return Object.fromEntries(
    [...new Set(scored.map((hit) => hit.displayName))].map((displayName) => {
      const entries = scored.filter((hit) => hit.displayName === displayName)
      const result = Array.from(
        new Set(entries.map((hit) => hit.encounterId))
      ).map((encounterId) => {
        const hits = entries.filter((hit) => hit.encounterId === encounterId)
        const expected =
          encounterId === 0 ? 65000 : encounterId === 1 ? 38000 : 20000
        const label = ['Main', 'Prime1', 'Prime2'][encounterId]!
        const perLoop = Object.fromEntries(
          hits.map(({ loopIndex, damageDealt }) => [
            loopIndex,
            {
              loopIndex,
              actualDamage: damageDealt,
              tokensSpent: 1,
              score: damageDealt / expected
            }
          ])
        )
        return [
          label + '_' + level,
          {
            actualDamage: total(hits),
            tokensSpent: hits.length,
            expectedDamage: expected * hits.length,
            score: average(hits) / expected,
            expectedTokens: 1200000 / expected,
            tier: 'officer_target',
            perLoop
          }
        ]
      })
      return [displayName, Object.fromEntries(result)]
    })
  )
}
