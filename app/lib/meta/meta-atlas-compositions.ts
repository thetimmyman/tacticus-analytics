// Adapter over the GLOBAL (not guild-scoped) `get_meta_atlas_authenticated` aggregate.

import type { TeamComposition } from '@tacticus/app-core/meta-analysis.types'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

export interface MetaAtlasAuthenticatedRow {
  team_hash: string
  team_composition: string | null
  meta_team: string | null
  boss_type: string | null
  boss_unit_id: string | null
  sub_boss_name: string | null
  encounter_index: number | null
  encounter_type: string | null
  rarity: string | null
  set_num: number | null
  rarity_set: string | null
  season: string | null
  attack_count: number | string | null
  damage_max: number | string | null
  damage_p90: number | string | null
  damage_p75: number | string | null
  damage_avg: number | string | null
  damage_stddev: number | string | null
  coef_variation: number | string | null
  damage_min: number | string | null
  distinct_players: number | string | null
  distinct_guilds: number | string | null
}

/** Mirrors the server's p_min_attacks clamp. */
export const META_ATLAS_MIN_ATTACKS_FLOOR = 10

const CACHE_TTL_MS = 5 * 60 * 1000
const CACHE_MAX_ENTRIES = 8

interface CacheEntry {
  expiresAt: number
  promise: Promise<MetaAtlasAuthenticatedRow[]>
}

const rowsCache = new Map<string, CacheEntry>()

type UntypedRpc = (
  fn: string,
  args: Record<string, unknown>
) => PromiseLike<{
  data: unknown
  error: { message: string; code?: string } | null
}>

function callMetaAtlasRpc(
  supabase: TypedSupabaseClient,
  args: Record<string, unknown>
) {
  const rpc = (
    supabase.rpc as unknown as (...rpcArgs: unknown[]) => unknown
  ).bind(supabase) as unknown as UntypedRpc
  return rpc('get_meta_atlas_authenticated', args)
}

/** Share a single season aggregate between recommendations and encounter queries. */
export async function fetchMetaAtlasSeasonRows(
  supabase: TypedSupabaseClient,
  season: string,
  minAttacks: number = META_ATLAS_MIN_ATTACKS_FLOOR
): Promise<MetaAtlasAuthenticatedRow[]> {
  const effectiveMinAttacks = Math.max(
    Number.isFinite(minAttacks) ? Math.trunc(minAttacks) : 0,
    META_ATLAS_MIN_ATTACKS_FLOOR
  )
  const cacheKey = `${season}::${effectiveMinAttacks}`
  const now = Date.now()

  const cached = rowsCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return cached.promise
  }

  const promise = (async () => {
    const { data, error } = await callMetaAtlasRpc(supabase, {
      p_min_attacks: effectiveMinAttacks,
      p_exclude_overkills: true,
      p_exclude_retreats: true,
      p_retreat_threshold: 10000,
      p_seasons: [season]
    })
    if (error) {
      throw new Error(`get_meta_atlas_authenticated failed: ${error.message}`)
    }
    return Array.isArray(data) ? (data as MetaAtlasAuthenticatedRow[]) : []
  })()

  // Never cache failures, or one transient error poisons every cell for the TTL.
  promise.catch(() => rowsCache.delete(cacheKey))

  if (rowsCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = rowsCache.keys().next().value
    if (oldestKey !== undefined) rowsCache.delete(oldestKey)
  }
  rowsCache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, promise })

  return promise
}

export function clearMetaAtlasRowsCacheForTests(): void {
  rowsCache.clear()
}

/** Parses `get_team_display()`: "Hero A, Hero B + MoW" (" + " only with a MoW). */
export function parseTeamCompositionDisplay(
  display: string | null | undefined
): { heroNames: string[]; mowName: string | null } {
  const trimmed = (display ?? '').trim()
  if (!trimmed) return { heroNames: [], mowName: null }

  const separatorIndex = trimmed.lastIndexOf(' + ')
  const heroesPart =
    separatorIndex >= 0 ? trimmed.slice(0, separatorIndex) : trimmed
  const mowPart =
    separatorIndex >= 0 ? trimmed.slice(separatorIndex + 3).trim() : ''

  const heroNames = heroesPart
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)

  return { heroNames, mowName: mowPart || null }
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function numberOrZero(value: unknown): number {
  return numberOrNull(value) ?? 0
}

export const DEFAULT_CELL_LIMIT = 50
export function eligibleAtlasBatch(
  size: number,
  encounter: number | null,
  limit: number
) {
  return (
    size >= 1024 &&
    size <= 100_000 &&
    Number.isSafeInteger(encounter) &&
    Number.isInteger(limit) &&
    limit > 0 &&
    limit <= DEFAULT_CELL_LIMIT
  )
}
type CellIndex = Map<string, MetaAtlasAuthenticatedRow[]>
// The RPC cache shares an immutable array across all concurrent boss requests.
// A refreshed season gets a new array and cannot inherit the prior ranking.
const rankedCells = new WeakMap<MetaAtlasAuthenticatedRow[], CellIndex | null>()

function cellKey(rarity: string, set: number, encounter: number) {
  return rarity + ':' + set + ':' + encounter
}

function indexCells(rows: MetaAtlasAuthenticatedRow[]): CellIndex | null {
  const rank = plannerBatch('atlas_cells')
  if (!rank) return null
  const ids = new Map<string, number>()
  const counts: number[] = []
  const cells = new Uint32Array(rows.length)
  const scores = new Float64Array(rows.length * 2)
  for (const [i, row] of rows.entries()) {
    const set = row.set_num ?? -1
    const encounter = row.encounter_index ?? 0
    const rarity = row.rarity ?? ''
    if (
      typeof rarity !== 'string' ||
      !Number.isSafeInteger(set) ||
      !Number.isSafeInteger(encounter)
    )
      return null
    const key = cellKey(rarity, set, encounter)
    let id = ids.get(key)
    if (id === undefined) {
      if (ids.size >= 512) return null
      id = ids.size
      ids.set(key, id)
      counts.push(0)
    }
    counts[id] = Math.min(DEFAULT_CELL_LIMIT, counts[id]! + 1)
    cells[i] = id
    scores[2 * i] = numberOrZero(row.damage_p90)
    scores[2 * i + 1] = numberOrZero(row.attack_count)
  }
  const result = rank(cells, scores, ids.size)
  if (
    !(result instanceof Uint32Array) ||
    result.length !== counts.reduce((a, b) => a + b, 0)
  )
    return null
  const index: CellIndex = new Map()
  const last = new Uint32Array(ids.size)
  const selected = new Uint8Array(rows.length)
  let cursor = 0
  for (const [key, id] of ids) {
    const group: MetaAtlasAuthenticatedRow[] = []
    let previous = -1
    for (let j = 0; j < counts[id]!; j++) {
      const i = result[cursor++]!
      if (cells[i] !== id) return null
      if (
        previous >= 0 &&
        (compareMetaAtlasRowsByStrength(rows[previous]!, rows[i]!) ||
          previous - i) >= 0
      )
        return null
      group.push(rows[i]!)
      selected[i] = 1
      previous = i
    }
    last[id] = previous
    index.set(key, group)
  }
  // A sorted prefix can still omit a stronger row or an earlier tie.
  for (let i = 0; i < cells.length; i++) {
    if (selected[i]) continue
    const cutoff = last[cells[i]!]!
    if (
      (scores[2 * cutoff]! - scores[2 * i]! ||
        scores[2 * cutoff + 1]! - scores[2 * i + 1]! ||
        i - cutoff) < 0
    )
      return null
  }
  return index
}

export function topAtlasRows(
  rows: MetaAtlasAuthenticatedRow[],
  cell: { rarity: string; set: number; encounterIndex: number | null },
  limit: number
) {
  if (
    cell.encounterIndex !== null &&
    Number.isSafeInteger(cell.set) &&
    eligibleAtlasBatch(rows.length, cell.encounterIndex, limit)
  ) {
    let index = rankedCells.get(rows)
    if (index === undefined) {
      try {
        index = indexCells(rows)
      } catch {
        index = null
      }
      rankedCells.set(rows, index)
    }
    if (index)
      return (
        index
          .get(cellKey(cell.rarity, cell.set, cell.encounterIndex))
          ?.slice(0, limit) ?? []
      )
  }
  return filterMetaAtlasRowsForCell(rows, cell)
    .sort(compareMetaAtlasRowsByStrength)
    .slice(0, limit)
}

export interface MetaAtlasCompositionOptions {
  minDamageMode: 'min-or-avg' | 'avg'
  standardDeviationMode: 'row-or-zero' | 'zero'
  coefficientFallback: number | null
  bossNameFallback: string
}

export type MetaAtlasComposition = TeamComposition & {
  bossName: string
  encounterId: number
}

/** CV (%) is the only stability signal the RPC exposes; lower is more stable. */
function deriveStability(coefVariation: number | null): {
  stabilityScore: number
  stabilityRank: 'High' | 'Medium' | 'Low'
} {
  if (coefVariation === null) {
    return { stabilityScore: 0, stabilityRank: 'Medium' }
  }
  return {
    stabilityScore: Math.max(0, Math.round(100 - coefVariation)),
    stabilityRank:
      coefVariation <= 30 ? 'High' : coefVariation <= 60 ? 'Medium' : 'Low'
  }
}

export function buildCompositionFromMetaAtlasRow(
  row: MetaAtlasAuthenticatedRow,
  context: { rarity: string; set: number; season: string },
  options: MetaAtlasCompositionOptions
): MetaAtlasComposition {
  const { heroNames, mowName } = parseTeamCompositionDisplay(
    row.team_composition
  )

  const heroDetails = JSON.stringify(
    heroNames.map((name) => ({ unitId: name }))
  )
  const machineOfWarDetails = mowName
    ? JSON.stringify({ unitId: mowName })
    : null

  const coefficientOfVariation =
    numberOrNull(row.coef_variation) ?? options.coefficientFallback
  const { stabilityScore, stabilityRank } = deriveStability(
    numberOrNull(row.coef_variation)
  )

  const avgDamage = numberOrZero(row.damage_avg)
  const minDamage =
    options.minDamageMode === 'min-or-avg'
      ? (numberOrNull(row.damage_min) ?? avgDamage)
      : avgDamage
  const standardDeviation =
    options.standardDeviationMode === 'row-or-zero'
      ? (numberOrNull(row.damage_stddev) ?? 0)
      : 0

  const categories = row.meta_team?.trim() ? [row.meta_team.trim()] : []

  return {
    observed: {
      p90: numberOrNull(row.damage_p90),
      minimum: numberOrNull(row.damage_min),
      variation: numberOrNull(row.coef_variation),
      players: numberOrNull(row.distinct_players),
      guilds: numberOrNull(row.distinct_guilds)
    },
    compositionKey: row.team_hash || heroNames.join('|'),
    compositionDisplay: heroNames.join(' + '),
    heroNames,
    heroDetails,
    machineOfWarDetails,
    battlesCount: numberOrZero(row.attack_count),
    minDamage,
    maxDamage: numberOrZero(row.damage_max),
    avgDamage,
    // No median in the RPC; average is the closest proxy.
    medianDamage: avgDamage,
    standardDeviation,
    coefficientOfVariation:
      coefficientOfVariation as MetaAtlasComposition['coefficientOfVariation'],
    stabilityScore,
    stabilityRank,
    playerCount: numberOrZero(row.distinct_players),
    guildCount: numberOrZero(row.distinct_guilds),
    playerNames: [],
    guildCodes: [],
    rarity: context.rarity,
    set: context.set,
    season: context.season,
    category: categories[0] || 'Other',
    categories,
    bossName:
      row.sub_boss_name?.trim() ||
      row.boss_type?.trim() ||
      options.bossNameFallback,
    encounterId: numberOrZero(row.encounter_index)
  }
}

export function compareMetaAtlasRowsByStrength(
  a: MetaAtlasAuthenticatedRow,
  b: MetaAtlasAuthenticatedRow
): number {
  const p90Delta = numberOrZero(b.damage_p90) - numberOrZero(a.damage_p90)
  if (p90Delta !== 0) return p90Delta
  return numberOrZero(b.attack_count) - numberOrZero(a.attack_count)
}

export function filterMetaAtlasRowsForCell(
  rows: MetaAtlasAuthenticatedRow[],
  cell: { rarity: string; set: number; encounterIndex: number | null }
): MetaAtlasAuthenticatedRow[] {
  return rows.filter((row) => {
    if ((row.rarity ?? '') !== cell.rarity) return false
    if ((row.set_num ?? -1) !== cell.set) return false
    if (cell.encounterIndex === null) return true
    return (row.encounter_index ?? 0) === cell.encounterIndex
  })
}
/** Best team per (rarity, set, encounter) from the global aggregate; guildFilter cannot scope it. */

export function pickBestRowPerCell(
  rows: MetaAtlasAuthenticatedRow[],
  rarities: string[]
): MetaAtlasAuthenticatedRow[] {
  if (eligibleRecommendations(rows.length, rarities.length)) {
    try {
      const winners = recommendationBatch(rows, rarities)
      if (winners) return winners
    } catch {
      // A missing or incompatible optional solver must preserve the scalar result.
    }
  }
  const rarityAllowList = new Set(rarities)
  const bestByCell = new Map<string, MetaAtlasAuthenticatedRow>()

  for (const row of rows) {
    const rarity = row.rarity ?? ''
    const set = row.set_num ?? -1
    const encounter = row.encounter_index ?? 0
    if (!rarityAllowList.has(rarity)) continue
    if (set < 0 || set > 4) continue
    if (encounter < 0 || encounter > 2) continue

    const cellKey = `${rarity}|${set}|${encounter}`
    const incumbent = bestByCell.get(cellKey)
    if (!incumbent || compareMetaAtlasRowsByStrength(row, incumbent) < 0) {
      bestByCell.set(cellKey, row)
    }
  }

  return [...bestByCell.values()]
}

export function eligibleRecommendations(size: number, rarities: number) {
  return size >= 4096 && size <= 100_000 && rarities > 0 && rarities <= 32
}

function recommendationBatch(
  rows: MetaAtlasAuthenticatedRow[],
  rarities: string[]
) {
  const best = plannerBatch('atlas_best')
  if (!best) return null
  const offsets = new Map(rarities.map((name, i) => [name, 1 + i * 15]))
  const cells = new Uint32Array(rows.length)
  const scores = new Float64Array(2 * rows.length)
  const seen = new Uint8Array(1 + 15 * rarities.length)
  const order: number[] = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    const offset = offsets.get(row.rarity ?? '')
    if (offset === undefined) continue
    const set = row.set_num ?? -1
    const encounter = row.encounter_index ?? 0
    if (!Number.isInteger(set) || !Number.isInteger(encounter)) return null
    if (set < 0 || set > 4 || encounter < 0 || encounter > 2) continue
    const cell = offset + set * 3 + encounter
    if (!seen[cell]) {
      seen[cell] = 1
      order.push(cell)
    }
    cells[i] = cell
    scores[2 * i] = numberOrZero(row.damage_p90)
    scores[2 * i + 1] = numberOrZero(row.attack_count)
  }
  const indices = best(cells, scores)
  if (!(indices instanceof Uint32Array) || indices.length !== order.length)
    return null
  const winners: MetaAtlasAuthenticatedRow[] = []
  for (let i = 0; i < indices.length; i++) {
    const index = indices[i]!
    if (index >= rows.length || cells[index] !== order[i]) return null
    winners.push(rows[index]!)
  }
  return winners
}
