import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'
import type { BattleQueryRow } from './types'

export const eligibleGuildReplay = (rows: number) =>
  rows >= 256 && rows <= 200_000

type Reading = {
  used: number
  last: string | null
  tokensAvailable: number
  tokenNextSeconds: number | null
  bombsAvailable: number
  bombNextSeconds: number | null
}

export function guildReplay(
  members: string[],
  current: BattleQueryRow[],
  previous: BattleQueryRow[],
  start: Date | undefined,
  now: number
) {
  const batch = plannerBatch('guild_replay')
  if (!batch || !eligibleGuildReplay(current.length + previous.length))
    return null
  const slots = new Map<string, number>()
  for (const id of members) slots.set(id, slots.get(id) ?? slots.size)
  const rows = [...current, ...previous]
  const packed = new Float64Array(rows.length * 3)
  for (const [i, row] of rows.entries()) {
    if (!row.userId || !row.startedOn) return null
    const ms = Date.parse(row.startedOn)
    if (!Number.isFinite(ms)) return null
    // Former members still contribute to the current guild maximum.
    const slot = slots.get(row.userId) ?? slots.size
    if (slot === slots.size) slots.set(row.userId, slot)
    packed[3 * i] = slot
    packed[3 * i + 1] = ms
    if (row.damageType === 'Bomb') continue
    if (row.damageType !== 'Battle') return null
    packed[3 * i + 2] =
      i >= current.length ? 1 : (row.damageDealt ?? 0) > 0 ? 3 : 2
  }
  if (slots.size > 10000) return null
  try {
    const out = batch(
      packed,
      slots.size,
      start && Math.floor(start.getTime() / 1000),
      now
    )
    if (
      !(out instanceof Float64Array) ||
      out.length !== 1 + slots.size * 5 ||
      !out.every((v) => Number.isSafeInteger(v) && v >= 0) ||
      out[0]! > current.length
    )
      return null
    const players = new Map<string, Reading>()
    for (const [id, slot] of slots) {
      const i = 1 + slot * 5
      const used = out[i]!
      const index = out[i + 1]!
      const bank = out[i + 2]!
      const tick = out[i + 3]!
      const bomb = out[i + 4]!
      if (
        used > current.length ||
        (index && rows[index - 1]?.userId !== id) ||
        bank > 3 ||
        tick >= 43200 ||
        (bank === 3 && tick)
      )
        return null
      players.set(id, {
        used,
        last: rows[index - 1]?.startedOn ?? null,
        tokensAvailable: bank,
        tokenNextSeconds: tick || null,
        bombsAvailable: bomb ? 0 : 1,
        bombNextSeconds: bomb || null
      })
    }
    return { players, maxPossible: out[0]! }
  } catch {
    return null
  }
}
