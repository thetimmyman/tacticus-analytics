import { attachScores } from './history-scores.ts'
import type { GuildHistoryRows, HistoricalDataRow } from './types'
import { isSweepBattle, type PartialBattleRow } from './utils.ts'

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
  slot?: number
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

export const shouldBatchHistory = (size: number) =>
  size >= 192 && size <= 500_000
type HistoryBatch = (
  lengths: Uint32Array,
  refs: Float64Array,
  hits: Float64Array
) => Float64Array

export function indexHistory(
  input: AggregationInput,
  battles = groupBattles(input.playerData, input.guildCode).battles,
  run?: HistoryBatch | null
) {
  return buildIndex(input, battles, run) ?? buildIndex(input, battles, null)!
}

function buildIndex(
  input: AggregationInput,
  battles: ReturnType<typeof groupBattles>['battles'],
  run?: HistoryBatch | null
) {
  const batch = run && shouldBatchHistory(input.playerData.length) ? run : null
  const hits = batch ? new Float64Array(input.playerData.length * 4) : null
  let cursor = 0
  let slots = 0
  const ordered: Sample[] = []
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
    // Repeated hits usually share the same target variant. Check the full
    // variant before reusing its key so interleaved sets remain independent.
    const recent = hits
      ? new Map<
          HistoricalDataRow['Name'],
          {
            rarity: HistoricalDataRow['rarity']
            set: HistoricalDataRow['set']
            key: string
          }
        >()
      : null
    for (const [row, code] of rows) {
      const sample =
        split && code
          ? bucket(candidates, code, () => ({
              count: 0,
              targets: new Map<string, Attempts>()
            }))
          : undefined
      if (sample) sample.count++
      const prior = recent?.get(row.Name)
      const same = prior && prior.rarity === row.rarity && prior.set === row.set
      const key = same
        ? prior.key
        : `${row.Name}_${row.rarity || ''}_${row.set ?? 0}`
      if (recent && !same)
        recent.set(row.Name, { rarity: row.rarity, set: row.set, key })
      const damage = row.damageDealt ?? 0
      const sweep = isSweepBattle(row as PartialBattleRow)
      function add(targets: Targets, guild?: string) {
        const a = bucket(targets, key, (): Attempts => ({
          slot: hits ? slots++ : undefined,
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
        } else if (!hits) {
          a.totalDamage += damage
          a.battleCount++
        }
        return a.slot
      }
      const pooled = add(all, split ? undefined : primary)
      const candidate = sample ? add(sample.targets, code) : -1
      if (hits) {
        hits[cursor++] = pooled!
        hits[cursor++] = candidate!
        hits[cursor++] = damage
        hits[cursor++] = Number(sweep)
      }
    }
    samples.set(season, { all, candidates })
    if (hits) {
      if (split) ordered.push({ targets: all, count: 0 })
      for (const sample of candidates.values()) ordered.push(sample)
    }
  }
  if (
    batch &&
    hits &&
    !reduceAttempts(batch, ordered, slots, hits.subarray(0, cursor))
  )
    return null
  return {
    guilds,
    tokens,
    samples,
    seasonsWithPlayerData,
    sweeps,
    scored: !!batch
  }
}

// Only request-local slots and measurements cross the boundary. A failed
// reduction discards the entire partial index before any caller sees it.
function reduceAttempts(
  run: HistoryBatch,
  samples: Sample[],
  size: number,
  hits: Float64Array
) {
  try {
    const refs = new Float64Array(3 * size)
    let i = 0
    for (const { targets } of samples)
      for (const g of targets.values()) {
        refs[i++] = g.slot!
        refs[i++] = g.cluster
        refs[i++] = g.guild
      }
    const out = run(
      Uint32Array.from(samples, (s) => s.targets.size),
      refs,
      hits
    )
    if (
      !(out instanceof Float64Array) ||
      out.length !== size * 6 + 2 * samples.length
    )
      return false
    for (const { targets } of samples)
      for (const g of targets.values()) {
        const start = 2 * g.slot!
        g.totalDamage = out[start]!
        g.battleCount = out[start + 1]!
        if (
          !Number.isFinite(g.totalDamage) ||
          !Number.isInteger(g.battleCount) ||
          g.battleCount < 0 ||
          g.battleCount > hits.length / 4 ||
          (!g.battleCount && (g.totalDamage !== 0 || !g.finishes.length))
        )
          return false
      }
    return attachScores(samples, size, out.subarray(size * 2))
  } catch {
    return false
  }
}
