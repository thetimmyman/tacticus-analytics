import type { DamageRow } from '@/app/lib/data/guild-token-performance'
import type { SolverWasmModule } from '@tacticus/solver-core/wasmLoader'

type Bucket = { key: string; id: string; encounter: number; count: number }

// Only historyRows-validated records enter this request-local index. Keep
// original strings in JS, including distinct numeric-looking player keys.
export function indexSavedHistory(
  rows: DamageRow[],
  run: NonNullable<SolverWasmModule['saved_history']>
) {
  const bosses: DamageRow[] = []
  const buckets: Bucket[] = []
  const byKey = new Map<
    string,
    { index: number; players: Map<string, number> }
  >()
  const input = new Float64Array(rows.length * 6)
  const ordinary: number[] = []
  const hits: number[] = []
  let offset = 0
  for (const row of rows) {
    if (typeof row.rarity !== 'string') return null
    const key =
      row.Name! + '_' + (row.rarity === 'Mythic' ? 'M' : 'L') + (row.set! + 1)
    let boss = byKey.get(key)
    if (!boss) {
      boss = { index: bosses.length, players: new Map() }
      bosses.push({ ...row })
      byKey.set(key, boss)
    }
    let bucket = -1
    if (row.userId) {
      bucket = boss.players.get(row.userId) ?? buckets.length
      if (bucket === buckets.length) {
        boss.players.set(row.userId, bucket)
        ordinary.push(0)
        hits.push(0)
        buckets.push({
          key,
          id: row.userId,
          encounter: row.encounterId!,
          count: 0
        })
      }
      hits[bucket]!++
      if (row.remainingHp !== 0 || row.damageDealt! >= (row.maxHp ?? 0))
        ordinary[bucket]!++
    }
    input[offset++] = boss.index
    input[offset++] = bucket
    input[offset++] = row.encounterId!
    input[offset++] = row.maxHp ?? 0
    input[offset++] = row.damageDealt!
    input[offset++] = Number(row.remainingHp === 0)
  }
  try {
    const output = run(input, bosses.length, buckets.length)
    if (
      !(output instanceof Float64Array) ||
      output.length !== bosses.length + buckets.length
    )
      return null
    for (const [i, boss] of bosses.entries()) {
      const peak = output[i]!
      if (!Number.isFinite(peak) || peak < (boss.maxHp ?? 0)) return null
      boss.maxHp = peak
    }
    for (const [i, bucket] of buckets.entries()) {
      const count = output[bosses.length + i]!
      if (!Number.isInteger(count) || count < ordinary[i]! || count > hits[i]!)
        return null
      bucket.count = count
    }
    return { bosses, buckets }
  } catch {
    return null
  }
}
