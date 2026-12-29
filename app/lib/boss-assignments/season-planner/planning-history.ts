import {
  plannerBatch,
  type SolverWasmModule
} from '../../../../packages/solver-core/src/wasmLoader.ts'
import {
  MAX_TOKENS,
  TWELVE_HOURS_IN_SECONDS as tick
} from '../../calculations/token-calculation.ts'
import { prepareTokenReplay } from './token-replay.ts'
import type { DamageRecord } from './damage-model'
import type { EOTGRData } from '@tacticus/app-core/types'

export type BattleQueryRow = Pick<
  EOTGRData,
  | 'userId'
  | 'displayName'
  | 'damageType'
  | 'startedOn'
  | 'damageDealt'
  | 'Name'
  | 'encounterId'
  | 'rarity'
  | 'set'
  | 'Season'
>

export type BattleRow = Omit<
  BattleQueryRow,
  'userId' | 'displayName' | 'startedOn'
> & {
  userId: string
  displayName: string
  startedOn: string
}

export function planningHistory(
  battles: BattleRow[],
  members: string[],
  season: string,
  seasonStartMs: number,
  lookbackStartMs: number,
  snapshotDate: Date,
  run = plannerBatch('planning_history')
) {
  if (
    run &&
    battles.length >= 512 &&
    battles.length <= 200000 &&
    members.length &&
    members.length <= 10000
  ) {
    const result = batchHistory(
      battles,
      members,
      season,
      seasonStartMs,
      lookbackStartMs,
      snapshotDate.getTime(),
      run
    )
    if (result) return result
  }
  const rosterIds = new Set(members)
  const availabilityEventsByPlayer = new Map<string, string[]>()
  const tokenRows: BattleRow[] = []

  for (const row of battles) {
    const startedMs = new Date(row.startedOn).getTime()
    if (
      rosterIds.has(row.userId) &&
      String(row.Season) === season &&
      startedMs >= seasonStartMs &&
      startedMs <= snapshotDate.getTime()
    )
      tokenRows.push(row)
    if (
      Number.isFinite(startedMs) &&
      startedMs >= lookbackStartMs &&
      startedMs <= snapshotDate.getTime()
    ) {
      if (!availabilityEventsByPlayer.has(row.userId)) {
        availabilityEventsByPlayer.set(row.userId, [])
      }
      availabilityEventsByPlayer.get(row.userId)!.push(row.startedOn)
    }
  }

  const damageRecords: DamageRecord[] = battles
    .filter((row) => {
      const startedMs = new Date(row.startedOn).getTime()
      return (
        row.damageType === 'Battle' &&
        typeof row.damageDealt === 'number' &&
        row.damageDealt > 0 &&
        Number.isFinite(startedMs) &&
        startedMs <= snapshotDate.getTime()
      )
    })
    .map(damageRecord)

  const usedByPlayer = new Map<string, number>()
  const recentByPlayer = new Map<string, number>()
  for (const row of battles) {
    if (row.damageType !== 'Battle') continue
    if (String(row.Season) !== season) continue
    if (!rosterIds.has(row.userId)) continue
    const startedMs = new Date(row.startedOn).getTime()
    if (!Number.isFinite(startedMs) || startedMs > snapshotDate.getTime()) {
      continue
    }
    usedByPlayer.set(row.userId, (usedByPlayer.get(row.userId) ?? 0) + 1)
    if (startedMs >= lookbackStartMs && startedMs <= snapshotDate.getTime()) {
      recentByPlayer.set(row.userId, (recentByPlayer.get(row.userId) ?? 0) + 1)
    }
  }

  const tokenStateFor = prepareTokenReplay(
    tokenRows,
    new Date(seasonStartMs),
    snapshotDate
  )

  return {
    availabilityEventsByPlayer,
    damageRecords,
    usedByPlayer,
    recentByPlayer,
    tokenStateFor
  }
}

function damageRecord(row: BattleRow): DamageRecord {
  return {
    playerId: row.userId,
    bossName: row.Name ?? 'UnknownBoss',
    encounterId: row.encounterId ?? 0,
    rarity: row.rarity ?? null,
    set: row.set ?? null,
    startedOn: row.startedOn,
    damageDealt: row.damageDealt ?? 0
  }
}

function batchHistory(
  rows: BattleRow[],
  members: string[],
  season: string,
  start: number,
  recent: number,
  now: number,
  run: NonNullable<SolverWasmModule['planning_history']>
) {
  const slots = new Map(members.map((id, i) => [id, i + 1]))
  const packed = new Float64Array(rows.length * 3)
  for (const [i, row] of rows.entries()) {
    if (row.damageType !== 'Battle' && row.damageType !== 'Bomb') return null
    packed[i * 3] = new Date(row.startedOn).getTime()
    packed[i * 3 + 1] =
      String(row.Season) === season ? (slots.get(row.userId) ?? 0) : 0
    packed[i * 3 + 2] =
      row.damageType === 'Bomb'
        ? -1
        : typeof row.damageDealt === 'number' && row.damageDealt > 0
          ? row.damageDealt
          : 0
  }
  let output: Float64Array
  try {
    output = run(packed, members.length, start, recent, now)
  } catch {
    return null
  }
  if (
    !(output instanceof Float64Array) ||
    output.length !== rows.length + members.length * 4
  )
    return null
  const availabilityEventsByPlayer = new Map<string, string[]>()
  const damageRecords: DamageRecord[] = []
  for (const [i, row] of rows.entries()) {
    const flags = output[i]!
    if (!Number.isInteger(flags) || flags < 0 || flags > 3) return null
    if (flags & 1) {
      const events = availabilityEventsByPlayer.get(row.userId)
      if (events) events.push(row.startedOn)
      else availabilityEventsByPlayer.set(row.userId, [row.startedOn])
    }
    if (flags & 2) {
      const record = damageRecord(row)
      record.startedMs = packed[i * 3]!
      damageRecords.push(record)
    }
  }
  const usedByPlayer = new Map<string, number>()
  const recentByPlayer = new Map<string, number>()
  const states = new Map<
    string,
    { available: number; nextRegenAt: number | null }
  >()
  let total = 0
  for (const [i, id] of members.entries()) {
    const offset = rows.length + 4 * i
    const used = output[offset]!,
      count = output[offset + 1]!,
      available = output[offset + 2]!,
      next = output[offset + 3]!
    total += used
    if (
      !Number.isInteger(used) ||
      total > rows.length ||
      !Number.isInteger(count) ||
      count < 0 ||
      count > used ||
      !Number.isInteger(available) ||
      available < 0 ||
      available > MAX_TOKENS ||
      !Number.isInteger(next) ||
      next < 0 ||
      next >= tick ||
      (available === MAX_TOKENS && next !== 0)
    )
      return null
    if (used) usedByPlayer.set(id, used)
    if (count) recentByPlayer.set(id, count)
    states.set(id, {
      available,
      nextRegenAt: available === MAX_TOKENS ? null : now + (next || tick) * 1000
    })
  }
  return {
    availabilityEventsByPlayer,
    damageRecords,
    usedByPlayer,
    recentByPlayer,
    tokenStateFor: (id: string) => ({ ...states.get(id)! })
  }
}
