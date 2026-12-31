import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import type { SeasonBoss } from '@/app/lib/loki/season-configs'
import { getBossCombatMetricsForEncounter } from '@/app/lib/dashboard/boss-metrics'
import {
  calculateBossCombatMetrics,
  type BossBattleRecord
} from '@/app/lib/dashboard/boss-metrics-model'
import {
  parseTimestampSafe,
  toNumber,
  toNullableNumber
} from '@/app/lib/dashboard/_internal/coercion'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'

const PAGE = 1000
// The old unpaged encounter select was bounded by PostgREST max_rows.
const SLOT_LIMIT = 10000

async function readRotation(
  client: TypedSupabaseClient,
  guild: string,
  season: string,
  slots: SeasonBoss[]
) {
  const groups = new Map<string, BossBattleRecord[]>()
  const filters = slots
    .map(({ rarity, set, encounter_id }) => {
      if (
        !Number.isSafeInteger(set) ||
        !Number.isSafeInteger(encounter_id) ||
        (rarity !== 'Legendary' && rarity !== 'Mythic')
      )
        throw new Error('Invalid rotation slot')
      groups.set(`${rarity}/${set}/${encounter_id}`, [])
      return `and(rarity.eq.${rarity},set.eq.${set},encounterId.eq.${encounter_id})`
    })
    .join(',')
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await client
      .from('EOT_GR_data')
      .select(
        'rarity, encounterId, set, loopIndex, startedOn, timestamp, completedOn, damageDealt, remainingHp, maxHp'
      )
      .eq('Guild', guild)
      .eq('Season', season)
      .eq('damageType', 'Battle')
      .or(filters)
      .order('set', { ascending: true })
      .order('loopIndex', { ascending: true })
      .order('timestamp', { ascending: true })
      .order('completedOn', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE - 1)
    if (error || !data) return null
    // A skewed rotation can fill pages with one capped slot. Bound the
    // scan and recover individually if later slots might still be missing.
    if (offset >= groups.size * SLOT_LIMIT) return null
    for (const row of data) {
      const bucket = groups.get(`${row.rarity}/${row.set}/${row.encounterId}`)
      if (bucket && bucket.length < SLOT_LIMIT) bucket.push(row)
    }
    if (
      data.length < PAGE ||
      [...groups.values()].every((group) => group.length === SLOT_LIMIT)
    )
      break
  }
  return slots.map((s) => groups.get(`${s.rarity}/${s.set}/${s.encounter_id}`)!)
}

async function nativeStats(groups: BossBattleRecord[][]) {
  const count = groups.reduce((n, g) => n + g.length, 0)
  // Small rotations don't warrant solver initialization or buffer copies.
  if (count < 256 || !(await initNodeSolver())) return null
  const batch = plannerBatch('rotation_stats')
  if (!batch) return null
  const rows = new Float64Array(count * 6)
  let i = 0
  for (const [slot, group] of groups.entries()) {
    for (const row of group) {
      rows[i++] = slot
      rows[i++] = row.loopIndex ?? 0
      rows[i++] =
        parseTimestampSafe(row.completedOn) ??
        parseTimestampSafe(row.timestamp) ??
        parseTimestampSafe(row.startedOn) ??
        0
      rows[i++] = toNumber(row.damageDealt)
      rows[i++] = toNullableNumber(row.remainingHp) ?? NaN
      rows[i++] = typeof row.maxHp === 'number' ? row.maxHp : NaN
    }
  }
  const result = batch(rows, groups.length)
  if (!(result instanceof Float64Array) || result.length !== groups.length * 4)
    return null
  const metrics = []
  for (const [index, group] of groups.entries()) {
    const damage = result[index * 4]!
    const tokens = result[index * 4 + 1]!
    const loops = result[index * 4 + 2]!
    const previous = result[index * 4 + 3]!
    if (
      !Number.isFinite(damage) ||
      (!group.length && damage !== 0) ||
      !Number.isInteger(tokens) ||
      !Number.isInteger(loops) ||
      !Number.isInteger(previous) ||
      previous < 0 ||
      previous > tokens ||
      previous >= Math.max(group.length, 1) ||
      loops < 0 ||
      loops > tokens ||
      tokens > group.length ||
      (loops === 0) !== (tokens === 0)
    )
      return null
    metrics.push(
      group.length
        ? {
            averageDamagePerHit: damage / group.length,
            averageTokensToKill: loops
              ? Number((tokens / loops).toFixed(1))
              : null,
            previousLoopTokens: previous || null
          }
        : null
    )
  }
  return metrics
}

export async function rotationCombat(
  client: TypedSupabaseClient,
  guild: string,
  season: string,
  slots: SeasonBoss[]
) {
  const groups = await readRotation(client, guild, season, slots).catch(
    () => null
  )
  // Never report a truncated page as a completed encounter. Recover each
  // slot independently so one failed read still leaves sibling stats intact.
  if (!groups)
    return Promise.all(
      slots.map((s) =>
        getBossCombatMetricsForEncounter(
          client,
          guild,
          season,
          s.encounter_id,
          s.set,
          s.rarity
        )
      )
    )
  return (
    (await nativeStats(groups).catch(() => null)) ??
    groups.map((group) => calculateBossCombatMetrics(group))
  )
}
