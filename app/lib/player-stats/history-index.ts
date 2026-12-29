import type { GuildHistoryRows, HistoricalDataRow } from './types'
import { isSweepBattle, type PartialBattleRow } from './utils'

export interface AggregationInput extends GuildHistoryRows {
  seasons: string[]
  playerData: HistoricalDataRow[]
  playerTokenData: HistoricalDataRow[]
  transferHistory: GuildHistoryRows[]
  clusterAvgData: Array<{
    Season: string
    boss_name: string
    rarity: string
    set: number
    cluster_avg: number
  }>
  resolvedPlayerId: string | null
}

export type Attempts = {
  totalDamage: number
  battleCount: number
  finishes: number[]
  cluster: number
  guild: number
  adjusted?: Float64Array
}

type Targets = Map<string, Attempts>
export type Sample = {
  count: number
  targets: Targets
  ranking?: { hits: number; score: number }
}

function bucket<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key)
  if (value === undefined) {
    value = create()
    map.set(key, value)
  }
  return value
}

function bySeason<T extends { season: string }>(rows: T[]) {
  const result = new Map<string, T[]>()
  for (const row of rows) bucket(result, row.season, () => []).push(row)
  return result
}

function guildIndex(history: GuildHistoryRows) {
  const averages = new Map<string, Map<string, number>>()
  for (const row of history.guildAvgRpcData)
    bucket(averages, row.season, () => new Map()).set(
      row.boss_key,
      row.avg_damage
    )
  return { averages, scores: bySeason(history.guildPlayerScoresData) }
}

// Keep original battle order for pooled boss details and exact score ties.
export function groupBattles(rows: HistoricalDataRow[], home: string) {
  const seasonsByGuild = new Map<string, Set<string>>()
  const battles = new Map<
    string,
    { codes: Set<string>; rows: [HistoricalDataRow, string][] }
  >()
  for (const row of rows) {
    const season = row.Season
    if (!season) continue
    const group = bucket(battles, season, () => ({
      codes: new Set<string>(),
      rows: [] as [HistoricalDataRow, string][]
    }))
    const code = row.Guild?.trim() || ''
    if (code) {
      group.codes.add(code)
      if (code !== home)
        bucket(seasonsByGuild, code, () => new Set<string>()).add(season)
    }
    group.rows.push([row, code])
  }
  return { battles, seasonsByGuild }
}

export function indexHistory(
  input: AggregationInput,
  battles = groupBattles(input.playerData, input.guildCode).battles
) {
  const guilds = new Map([[input.guildCode, guildIndex(input)]])
  for (const history of input.transferHistory)
    bucket(guilds, history.guildCode, () => guildIndex(history))
  const clusters = new Map<string, Map<string, number>>()
  for (const row of input.clusterAvgData) {
    const key = `${row.boss_name}_${row.rarity}_${row.set ?? 0}`
    bucket(clusters, row.Season, () => new Map()).set(key, row.cluster_avg || 0)
  }
  const seasonsWithPlayerData = new Set(battles.keys())
  const tokens = new Map<string, { damage: number; count: number }>()
  for (const { Season, damageDealt } of input.playerTokenData) {
    if (!Season) continue
    seasonsWithPlayerData.add(Season)
    const total = bucket(tokens, Season, () => ({ damage: 0, count: 0 }))
    total.damage += damageDealt || 0
    total.count++
  }
  const sweeps: Attempts[] = []
  const samples = new Map<
    string,
    { all: Targets; candidates: Map<string, Sample> }
  >()
  for (const [season, { codes, rows }] of battles) {
    const split = codes.size > 1
    const primary = [...codes][0] ?? input.guildCode
    const all: Targets = new Map()
    const candidates = new Map<string, Sample>()
    if (!split) candidates.set(primary, { count: 0, targets: all })
    const cluster = clusters.get(season)
    for (const [row, code] of rows) {
      const sample =
        split && code
          ? bucket(candidates, code, () => ({
              count: 0,
              targets: new Map<string, Attempts>()
            }))
          : undefined
      if (sample) sample.count++
      const key = `${row.Name}_${row.rarity || ''}_${row.set ?? 0}`
      const damage = row.damageDealt ?? 0
      const sweep = isSweepBattle(row as PartialBattleRow)
      function add(targets: Targets, guild?: string) {
        const a = bucket(targets, key, (): Attempts => ({
          totalDamage: 0,
          battleCount: 0,
          finishes: [],
          cluster: cluster?.get(key) ?? 0,
          guild: guild
            ? (guilds.get(guild)?.averages.get(season)?.get(key) ?? 0)
            : 0
        }))
        if (sweep) {
          if (!a.finishes.length && (a.cluster > 0 || a.guild > 0))
            sweeps.push(a)
          a.finishes.push(damage)
        } else {
          a.totalDamage += damage
          a.battleCount++
        }
      }
      add(all, split ? undefined : primary)
      if (sample) add(sample.targets, code)
    }
    samples.set(season, { all, candidates })
  }
  return { guilds, tokens, samples, seasonsWithPlayerData, sweeps }
}
