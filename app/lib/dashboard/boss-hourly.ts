import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'
import type { BossTimeRecord } from './boss-metrics-model'
import {
  parseTimestampSafe,
  toNumber,
  toNullableNumber,
  toPositiveNumberOrNull
} from './_internal/coercion.ts'

export function eligibleHourlyBatch(size: number) {
  return size >= 128 && size <= 100_000
}

function index(value: unknown) {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number.parseInt(value, 10)
        : 0
  return Number.isFinite(n) ? n : 0
}

function bossKey(row: BossTimeRecord) {
  return `${row.Name ?? 'Unknown Boss'}_${row.rarity ?? 'Legendary'}_${index(row.set)}_${row.encounterId ?? 0}`
}

export function calculateAverageDamagePerHour(
  records: BossTimeRecord[]
): number | null {
  const batch =
    eligibleHourlyBatch(records.length) && plannerBatch('boss_hourly')
  if (!batch) return scalar(records)
  const bosses = new Map<string, number>()
  const rows = new Float64Array(records.length * 7)
  let offset = 0
  let total = 0
  for (const row of records) {
    const damage = toNumber(row.damageDealt)
    const loop = index(row.loopIndex)
    // Only reorder sums when every possible partial sum stays exact.
    total += damage
    if (
      !Number.isSafeInteger(damage) ||
      damage < 0 ||
      !Number.isSafeInteger(total) ||
      !Number.isSafeInteger(loop)
    )
      return scalar(records)
    const key = bossKey(row)
    let boss = bosses.get(key)
    if (boss === undefined) {
      boss = bosses.size
      bosses.set(key, boss)
    }
    const start = parseTimestampSafe(row.startedOn)
    const end = parseTimestampSafe(row.completedOn)
    const stamp =
      start === null || end === null ? parseTimestampSafe(row.timestamp) : null
    const remaining = toNullableNumber(row.remainingHp)
    rows[offset++] = boss
    rows[offset++] = loop
    rows[offset++] = start ?? stamp ?? end ?? NaN
    rows[offset++] = end ?? stamp ?? start ?? NaN
    rows[offset++] = damage
    rows[offset++] = Number(remaining !== null && remaining <= 0)
    // A present but invalid cap still blocks later caps.
    rows[offset++] =
      row.maxHp == null ? NaN : (toPositiveNumberOrNull(row.maxHp) ?? 0)
  }
  try {
    const result = batch(rows)
    const [sum, count] = result
    if (
      result.length === 2 &&
      sum !== undefined &&
      Number.isFinite(sum) &&
      sum >= 0 &&
      count !== undefined &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= records.length
    ) {
      if (count) return Math.round(sum / count)
      if (!sum) return null
    }
  } catch {
    // A trapped bundle must not drop the home summary metric.
  }
  return scalar(records)
}

const timestampForSort = (row: BossTimeRecord): number =>
  parseTimestampSafe(row.completedOn) ??
  parseTimestampSafe(row.timestamp) ??
  parseTimestampSafe(row.startedOn) ??
  0

function scalar(records: BossTimeRecord[]): number | null {
  const bossGroups = new Map<string, BossTimeRecord[]>()
  for (const record of records) {
    const key = bossKey(record)
    bossGroups.set(key, [...(bossGroups.get(key) ?? []), record])
  }

  const rates: number[] = []
  for (const battles of bossGroups.values()) {
    const loops = new Map<number, BossTimeRecord[]>()
    for (const battle of battles) {
      const loop = index(battle.loopIndex)
      loops.set(loop, [...(loops.get(loop) ?? []), battle])
    }
    for (const loopBattles of loops.values()) {
      loopBattles.sort((a, b) => timestampForSort(a) - timestampForSort(b))
      const damage = loopBattles.reduce(
        (sum, row) => sum + toNumber(row.damageDealt ?? 0),
        0
      )
      const starts = loopBattles
        .map(
          (row) =>
            parseTimestampSafe(row.startedOn) ??
            parseTimestampSafe(row.timestamp) ??
            parseTimestampSafe(row.completedOn)
        )
        .filter((value): value is number => value !== null)
      const ends = loopBattles
        .map(
          (row) =>
            parseTimestampSafe(row.completedOn) ??
            parseTimestampSafe(row.timestamp) ??
            parseTimestampSafe(row.startedOn)
        )
        .filter((value): value is number => value !== null)
      const first = starts.length > 0 ? Math.min(...starts) : null
      const last = ends.length > 0 ? Math.max(...ends) : null
      const durationMinutes =
        first !== null && last !== null && last > first
          ? (last - first) / 60_000
          : null
      const remaining = toNullableNumber(
        loopBattles.at(-1)?.remainingHp ?? null
      )
      const maxHp = toPositiveNumberOrNull(
        loopBattles.find((row) => row.maxHp != null)?.maxHp ?? null
      )
      const defeated =
        (remaining !== null && remaining <= 0) ||
        (maxHp !== null && damage >= maxHp)
      if (defeated && durationMinutes !== null && durationMinutes > 0) {
        rates.push((damage * 60) / durationMinutes)
      }
    }
  }
  return rates.length > 0
    ? Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length)
    : null
}
