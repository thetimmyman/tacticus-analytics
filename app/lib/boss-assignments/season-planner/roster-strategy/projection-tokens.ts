import { plannerBatch } from '../../../../../packages/solver-core/src/wasmLoader.ts'
import {
  MAX_TOKENS,
  TWELVE_HOURS_IN_SECONDS as tick
} from '../../../calculations/token-calculation.ts'
import type { StrategyBattleRow } from './types'

export function projectionTokens(
  windows: {
    season: string
    seasonStartMs: number
    effectiveSnapshotMs: number
  }[],
  rows: Pick<
    StrategyBattleRow,
    'Season' | 'userId' | 'startedOn' | 'damageType'
  >[],
  times: ReadonlyMap<string, number>,
  batch = plannerBatch('projection_tokens')
) {
  if (
    !batch ||
    rows.length < 512 ||
    rows.length > 200000 ||
    !windows.length ||
    windows.length > 5
  )
    return null
  const seasons = new Map(windows.map((w, i) => [w.season, i]))
  if (seasons.size !== windows.length) return null
  const bounds = Float64Array.from(
    windows.flatMap((w) => [w.seasonStartMs, w.effectiveSnapshotMs])
  )
  const players = new Map<string, number>()
  const packed = new Float64Array(rows.length * 4)
  let end = 0
  for (const row of rows) {
    const season = seasons.get(String(row.Season))
    if (season === undefined || row.damageType === 'Bomb') continue
    const ms = times.get(row.startedOn) ?? Date.parse(row.startedOn)
    if (!Number.isFinite(ms)) continue
    let player = players.get(row.userId)
    if (player === undefined) {
      player = players.size + 1
      if (player >= 10000) return null
      players.set(row.userId, player)
    }
    packed[end++] = season
    packed[end++] = player
    packed[end++] = ms
    packed[end++] = row.damageType === 'Battle' ? 2 : 1
  }
  if (end < 512 * 4) return null
  const stride = players.size + 1
  let out: Float64Array
  try {
    out = batch(bounds, packed.subarray(0, end), stride)
  } catch {
    return null
  }
  if (
    !(out instanceof Float64Array) ||
    out.length !== 3 * stride * windows.length
  )
    return null
  let total = 0
  for (let i = 0; i < out.length; i += 3) {
    const used = out[i]!,
      bank = out[i + 1]!,
      next = out[i + 2]!
    total += used
    if (
      !Number.isInteger(used) ||
      used < 0 ||
      total > end / 4 ||
      !Number.isInteger(bank) ||
      bank < 0 ||
      bank > MAX_TOKENS ||
      !Number.isInteger(next) ||
      next < 0 ||
      next >= tick ||
      (bank === MAX_TOKENS && next !== 0)
    )
      return null
  }
  return windows.map(({ effectiveSnapshotMs }, season) => {
    const base = season * stride * 3
    const spent = new Map<string, number>()
    for (const [id, slot] of players) {
      const count = out[base + slot * 3]!
      if (count) spent.set(id, count)
    }
    return {
      spent,
      tokenStateFor: (id: string) => {
        const i = base + (players.get(id) ?? 0) * 3
        const available = out[i + 1]!
        return {
          available,
          nextRegenAt:
            available === MAX_TOKENS
              ? null
              : effectiveSnapshotMs + (out[i + 2] || tick) * 1000
        }
      }
    }
  })
}
