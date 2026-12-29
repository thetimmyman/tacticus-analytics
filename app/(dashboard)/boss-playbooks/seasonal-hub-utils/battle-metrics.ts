import 'server-only'

import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { seasonalBattleMetricKey } from './keys'
import type { SeasonalHubBattleMetrics, SeasonalHubRarity } from './types'

type Rows = readonly Record<string, unknown>[]
type Metrics = Record<string, Record<string, SeasonalHubBattleMetrics>>
const width = 6
const minimumHits = 256

// Keep the query's numeric and string coercions identical on both paths.
function visitBattles(
  rows: Rows,
  visit: (
    season: number,
    rarity: SeasonalHubRarity,
    setNumber: number,
    encounterIndex: number,
    damage: number,
    loop: number
  ) => void
) {
  rows.forEach((row) => {
    const season = Number(row.Season)
    const rarity =
      row.rarity === 'Mythic' || row.rarity === 'Legendary' ? row.rarity : null
    const setNumber =
      typeof row.set === 'number'
        ? row.set
        : Number.parseInt(String(row.set ?? ''), 10)
    const encounterIndex =
      typeof row.encounterId === 'number'
        ? row.encounterId
        : Number.parseInt(String(row.encounterId ?? ''), 10)
    const damage =
      typeof row.damageDealt === 'number'
        ? row.damageDealt
        : Number.parseFloat(String(row.damageDealt ?? ''))
    if (
      !Number.isFinite(season) ||
      !rarity ||
      !Number.isFinite(setNumber) ||
      !Number.isFinite(encounterIndex) ||
      encounterIndex < 0 ||
      encounterIndex > 2 ||
      !Number.isFinite(damage) ||
      damage < 0
    ) {
      return
    }

    const loopIndex =
      typeof row.loopIndex === 'number'
        ? row.loopIndex
        : Number.parseInt(String(row.loopIndex ?? '0'), 10)
    visit(
      season,
      rarity,
      setNumber,
      encounterIndex,
      damage,
      Number.isFinite(loopIndex) ? loopIndex : 0
    )
  })
}

// Each group points back to its first valid hit. Build string keys only
// for distinct slots, in the order the original Map would encounter them.
function unpack(hits: Float64Array, result: Float64Array): Metrics | null {
  if (!(result instanceof Float64Array) || result.length > hits.length)
    return null
  const out: Metrics = {}
  const size = hits.length / width
  let previous = -1
  let counted = 0
  let offset = 0
  while (offset < result.length) {
    const first = result[offset++]!
    const totalDamage = result[offset++]!
    const sampleCount = result[offset++]!
    const loops = result[offset++]!
    if (
      !Number.isInteger(first) ||
      first <= previous ||
      first > counted ||
      first >= size ||
      !Number.isFinite(totalDamage) ||
      totalDamage < hits[first * width + 4]! ||
      !Number.isInteger(sampleCount) ||
      sampleCount <= 0 ||
      sampleCount > size - counted ||
      !Number.isInteger(loops) ||
      loops < 1 ||
      loops > sampleCount ||
      offset + 2 * loops > result.length
    )
      return null

    const base = first * width
    const season = hits[base]!
    const slotKey = seasonalBattleMetricKey({
      rarity: hits[base + 1] ? 'Mythic' : 'Legendary',
      setNumber: hits[base + 2]!,
      encounterIndex: hits[base + 3]!
    })
    const slots = (out[season] ??= {})
    if (slots[slotKey]) return null
    const tokensByLoop: SeasonalHubBattleMetrics['tokensByLoop'] = []
    let last = -Infinity
    let remaining = sampleCount
    let includesFirst = false
    for (let i = 0; i < loops; i++) {
      const loopIndex = result[offset++]!
      const tokens = result[offset++]!
      if (
        !Number.isSafeInteger(loopIndex) ||
        loopIndex <= last ||
        !Number.isInteger(tokens) ||
        tokens <= 0 ||
        tokens > remaining
      )
        return null
      tokensByLoop.push({ loopIndex, tokens })
      if (loopIndex === hits[base + 5]) includesFirst = true
      last = loopIndex
      remaining -= tokens
    }
    if (!includesFirst || remaining !== 0) return null
    slots[slotKey] = {
      averageDamage: totalDamage / sampleCount,
      totalDamage,
      sampleCount,
      totalTokens: sampleCount,
      tokensByLoop
    }
    counted += sampleCount
    previous = first
  }
  return counted === size ? out : null
}

async function batchMetrics(rows: Rows): Promise<Metrics | null> {
  if (rows.length < minimumHits || rows.length > 10_000) return null
  try {
    if (!(await initNodeSolver())) return null
    const run = plannerBatch('seasonal_battle_metrics')
    if (!run) return null
    const buffer = new Float64Array(rows.length * width)
    let offset = 0
    visitBattles(rows, (season, rarity, set, encounter, damage, loop) => {
      buffer[offset++] = season
      buffer[offset++] = Number(rarity === 'Mythic')
      buffer[offset++] = set
      buffer[offset++] = encounter
      buffer[offset++] = damage
      buffer[offset++] = loop
    })
    if (offset < minimumHits * width) return null
    const hits = buffer.subarray(0, offset)
    return unpack(hits, run(hits))
  } catch {
    return null
  }
}

export async function summarizeSeasonalBattles(rows: Rows): Promise<Metrics> {
  const metrics = await batchMetrics(rows)
  if (metrics) return metrics
  type Bucket = {
    totalDamage: number
    sampleCount: number
    loops: Map<number, number>
  }
  const buckets = new Map<string, Bucket>()
  visitBattles(
    rows,
    (season, rarity, setNumber, encounterIndex, damage, loop) => {
      const slotKey = seasonalBattleMetricKey({
        rarity,
        setNumber,
        encounterIndex
      })
      const key = `${season}__${slotKey}`
      const bucket = buckets.get(key) ?? {
        totalDamage: 0,
        sampleCount: 0,
        loops: new Map()
      }
      bucket.totalDamage += damage
      bucket.sampleCount += 1
      bucket.loops.set(loop, (bucket.loops.get(loop) ?? 0) + 1)
      buckets.set(key, bucket)
    }
  )

  const out: Metrics = {}
  buckets.forEach((bucket, key) => {
    const [season, ...slotParts] = key.split('__')
    const slotKey = slotParts.join('__')
    if (!season || !slotKey) return
    out[season] ??= {}
    out[season][slotKey] = {
      averageDamage:
        bucket.sampleCount > 0 ? bucket.totalDamage / bucket.sampleCount : null,
      totalDamage: bucket.totalDamage,
      sampleCount: bucket.sampleCount,
      totalTokens: bucket.sampleCount,
      tokensByLoop: Array.from(bucket.loops.entries())
        .map(([loopIndex, tokens]) => ({ loopIndex, tokens }))
        .sort((a, b) => a.loopIndex - b.loopIndex)
    }
  })
  return out
}
