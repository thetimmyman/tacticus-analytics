import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'
import type { BossBattleRecord } from './boss-metrics-model'
import {
  parseTimestampSafe,
  toNonNegativeNumberOrNull,
  toNullableNumber,
  toNumber
} from './_internal/coercion.ts'

interface BossLoopSummary {
  set: number
  loopIndex: number
  sequence: number
  displayLoop: number
  tokens: number
  firstStart: number | null
  lastEnd: number | null
  defeated: boolean
  totalDamage: number
}

export function eligibleLoopBatch(size: number) {
  return size >= 512 && size <= 100_000
}

function loopNumber(record: BossBattleRecord) {
  const raw = record.loopIndex
  const parsed = typeof raw === 'string' ? Number.parseInt(raw, 10) : raw
  return typeof parsed === 'number' && Number.isFinite(parsed)
    ? Math.trunc(parsed)
    : 0
}
function setNumber(record: BossBattleRecord) {
  return Math.trunc(toNonNegativeNumberOrNull(record.set) ?? 0)
}

export function buildLoopSummaries(
  records: BossBattleRecord[]
): BossLoopSummary[] {
  return eligibleLoopBatch(records.length)
    ? buildLoopSummariesWithSolver(records)
    : scalar(records)
}

// Keep the full binding cost measurable below the dashboard cutoff.
export function buildLoopSummariesWithSolver(
  records: BossBattleRecord[]
): BossLoopSummary[] {
  const batch = plannerBatch('boss_loops')
  if (!batch) return scalar(records)
  const rows = new Float64Array(records.length * 7)
  let offset = 0
  let total = 0
  for (const record of records) {
    const set = setNumber(record)
    const loop = loopNumber(record)
    const damage = toNumber(record.damageDealt)
    const remaining = toNullableNumber(record.remainingHp)
    const cap = typeof record.maxHp === 'number' ? record.maxHp : null
    total += damage
    // Chronological addition can only be reordered for exact sums.
    if (
      !Number.isSafeInteger(set) ||
      !Number.isSafeInteger(loop) ||
      !Number.isSafeInteger(damage) ||
      damage < 0 ||
      !Number.isSafeInteger(total) ||
      (remaining !== null && !Number.isFinite(remaining)) ||
      (cap !== null && !Number.isFinite(cap))
    )
      return scalar(records)
    const start = parseTimestampSafe(record.startedOn)
    const end = parseTimestampSafe(record.completedOn)
    const stamp =
      start === null || end === null
        ? parseTimestampSafe(record.timestamp)
        : null
    rows[offset++] = set
    rows[offset++] = loop
    rows[offset++] = start ?? stamp ?? end ?? NaN
    rows[offset++] = end ?? stamp ?? start ?? NaN
    rows[offset++] = damage
    rows[offset++] = remaining ?? NaN
    rows[offset++] = cap ?? NaN
  }
  try {
    const result = unpack(batch(rows), records.length, total)
    if (result) return result
  } catch {
    // A trap leaves the original encounter history intact.
  }
  return scalar(records)
}

function unpack(output: Float64Array, count: number, total: number) {
  if (
    !(output instanceof Float64Array) ||
    output.length % 8 ||
    output.length > count * 8
  )
    return null
  const loops: BossLoopSummary[] = []
  for (let i = 0; i < output.length; i += 8) {
    const set = output[i]!,
      loopIndex = output[i + 1]!,
      displayLoop = output[i + 2]!,
      tokens = output[i + 3]!
    const start = output[i + 4]!,
      end = output[i + 5]!,
      kill = output[i + 6]!,
      totalDamage = output[i + 7]!
    const prev = loops.at(-1)
    if (
      !Number.isSafeInteger(set) ||
      set < 0 ||
      !Number.isSafeInteger(loopIndex) ||
      !Number.isSafeInteger(displayLoop) ||
      !Number.isSafeInteger(tokens) ||
      tokens <= 0 ||
      tokens > count ||
      !Number.isSafeInteger(totalDamage) ||
      totalDamage < 0 ||
      totalDamage > total ||
      (kill !== 0 && kill !== 1) ||
      !(
        (Number.isNaN(start) && Number.isNaN(end)) ||
        (Number.isSafeInteger(start) && Number.isSafeInteger(end))
      ) ||
      (prev &&
        (prev.loopIndex > loopIndex ||
          (prev.loopIndex === loopIndex && prev.set >= set)))
    )
      return null
    count -= tokens
    total -= totalDamage
    loops.push({
      set,
      loopIndex,
      displayLoop,
      tokens,
      sequence: loops.length,
      firstStart: Number.isNaN(start) ? null : start,
      lastEnd: Number.isNaN(end) ? null : end,
      defeated: kill === 1,
      totalDamage
    })
  }
  return count === 0 && total === 0 ? loops : null
}

const scalar = (records: BossBattleRecord[]): BossLoopSummary[] => {
  if (records.length === 0) return []
  const buckets = new Map<
    string,
    { set: number; loopIndex: number; records: BossBattleRecord[] }
  >()
  for (const record of records) {
    const loopIndex = loopNumber(record)
    const set = setNumber(record)
    const key = `${set}|${loopIndex}`
    const bucket = buckets.get(key)
    if (bucket) bucket.records.push(record)
    else buckets.set(key, { set, loopIndex, records: [record] })
  }

  const entries = [...buckets.values()].sort(
    (a, b) => a.loopIndex - b.loopIndex || a.set - b.set
  )
  const loopsBySet = new Map<number, number[]>()
  for (const entry of entries) {
    loopsBySet.set(entry.set, [
      ...(loopsBySet.get(entry.set) ?? []),
      entry.loopIndex
    ])
  }
  const normalizationBySet = new Map<
    number,
    { hasZeroBased: boolean; isSkipping: boolean }
  >()
  for (const [set, loops] of loopsBySet) {
    const sorted = loops.filter(Number.isFinite).sort((a, b) => a - b)
    normalizationBySet.set(set, {
      hasZeroBased: sorted.includes(0),
      // Some API tier values step by 2.
      isSkipping:
        sorted.length >= 2 &&
        sorted.every(
          (loop, index) => index === 0 || loop === sorted[index - 1]! + 2
        )
    })
  }

  return entries.map((entry, sequence) => {
    const sorted = [...entry.records].sort(
      (a, b) => timestampForSort(a) - timestampForSort(b)
    )
    const starts = sorted
      .map(
        (row) =>
          parseTimestampSafe(row.startedOn) ??
          parseTimestampSafe(row.timestamp) ??
          parseTimestampSafe(row.completedOn)
      )
      .filter((value): value is number => value !== null)
    const ends = sorted
      .map(
        (row) =>
          parseTimestampSafe(row.completedOn) ??
          parseTimestampSafe(row.timestamp) ??
          parseTimestampSafe(row.startedOn)
      )
      .filter((value): value is number => value !== null)
    const totalDamage = sorted.reduce(
      (sum, row) => sum + toNumber(row.damageDealt),
      0
    )
    const finalRemaining = toNullableNumber(sorted.at(-1)?.remainingHp ?? null)
    // Includes 0: maxHp=0 rows must classify as defeated, or they become phantom current loops.
    const maxHp = toNullableNumber(
      sorted.find((row) => typeof row.maxHp === 'number')?.maxHp ?? null
    )
    const normalization = normalizationBySet.get(entry.set) ?? {
      hasZeroBased: false,
      isSkipping: false
    }
    const displayLoop = normalization.isSkipping
      ? Math.floor(entry.loopIndex / 2) + 1
      : normalization.hasZeroBased
        ? entry.loopIndex + 1
        : Math.max(entry.loopIndex, 0)
    return {
      set: entry.set,
      loopIndex: entry.loopIndex,
      sequence,
      displayLoop,
      tokens: sorted.length,
      firstStart: starts.length > 0 ? Math.min(...starts) : null,
      lastEnd: ends.length > 0 ? Math.max(...ends) : null,
      defeated:
        finalRemaining !== null
          ? finalRemaining <= 0
          : maxHp !== null
            ? totalDamage >= maxHp
            : false,
      totalDamage
    }
  })
}

const timestampForSort = (row: BossBattleRecord): number =>
  parseTimestampSafe(row.completedOn) ??
  parseTimestampSafe(row.timestamp) ??
  parseTimestampSafe(row.startedOn) ??
  0
