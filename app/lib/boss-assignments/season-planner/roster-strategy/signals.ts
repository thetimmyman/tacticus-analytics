import { plannerBatch } from '../../../../../packages/solver-core/src/wasmLoader.ts'
import type { buildDamageModel, DamageRecord } from '../damage-model'
import type { StrategyBattleRow } from './types'

function select(input: Float64Array, start: number, end: number) {
  try {
    const result = plannerBatch('projection_signals')?.(input, start, end)
    if (
      result instanceof Float64Array &&
      result.length === input.length / 2 + 1 &&
      Number.isFinite(result[0]) &&
      result[0]! >= 0 &&
      result
        .subarray(1)
        .every((n) => n === 0 || n === 1 || n === 3 || n === 4 || n === 7)
    )
      return result
  } catch {
    // Older bundles and failed calls use the scalar window below.
  }
  return null
}

// Request-local. A future snapshot can resolve to different wall-clock
// cutoffs, so only reuse an exact reference time.
export function prepareSignalHistory(
  rows: StrategyBattleRow[],
  days: number,
  build: typeof buildDamageModel,
  timestamp = (row: StrategyBattleRow) => new Date(row.startedOn).getTime()
) {
  const input =
    rows.length >= 512 &&
    rows.length <= 200_000 &&
    plannerBatch('projection_signals')
      ? new Float64Array(rows.length * 2)
      : null
  if (input) {
    for (const [i, row] of rows.entries()) {
      input[2 * i] = timestamp(row)
      input[2 * i + 1] =
        row.damageType !== 'Battle'
          ? -1
          : typeof row.damageDealt === 'number' && row.damageDealt > 0
            ? row.damageDealt
            : 0
    }
  }

  function compute(end: number) {
    const start = end - days * 86_400_000
    const result = input && select(input, start, end)
    const recent = new Map<string, number>()
    const events = new Map<string, string[]>()
    const records: DamageRecord[] = []
    let sum = 0
    for (const [i, row] of rows.entries()) {
      const startedMs = input ? input[2 * i]! : timestamp(row)
      if (!result && (!Number.isFinite(startedMs) || startedMs > end)) continue
      const flags = result?.[i + 1]
      if (flags === undefined ? startedMs >= start : flags & 1) {
        const list = events.get(row.userId) ?? []
        list.push(row.startedOn)
        events.set(row.userId, list)
        if (flags === undefined ? row.damageType === 'Battle' : flags & 2)
          recent.set(row.userId, (recent.get(row.userId) ?? 0) + 1)
      }
      if (
        flags === undefined
          ? row.damageType === 'Battle' &&
            typeof row.damageDealt === 'number' &&
            row.damageDealt > 0
          : flags & 4
      ) {
        const damageDealt = row.damageDealt ?? 0
        if (!result) sum += damageDealt
        records.push({
          playerId: row.userId,
          bossName: row.Name ?? 'UnknownBoss',
          encounterId: row.encounterId ?? 0,
          rarity: row.rarity ?? null,
          set: row.set ?? null,
          startedOn: row.startedOn,
          startedMs,
          damageDealt
        })
      }
    }
    return {
      recent,
      events,
      damageModel: build(records, { referenceAt: new Date(end).toISOString() }),
      guildAvgTokenDamage:
        result?.[0] ?? (records.length ? sum / records.length : 0)
    }
  }
  let cached: { end: number; value: ReturnType<typeof compute> } | undefined
  return (end: number) => {
    if (cached?.end !== end) cached = { end, value: compute(end) }
    return cached.value
  }
}
