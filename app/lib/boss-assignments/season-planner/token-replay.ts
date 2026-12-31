import { plannerBatch } from '../../../../packages/solver-core/src/wasmLoader.ts'
import {
  calculateTokenAvailability,
  replaySortedBattles,
  getTokenAvailability,
  MAX_TOKENS,
  TWELVE_HOURS_IN_SECONDS as tick
} from '../../calculations/token-calculation.ts'

type History = Parameters<typeof getTokenAvailability>[1]
type Row = {
  userId: string
  startedOn: string
  damageType: string | null
  displayName: string | null
}

export function replayTokenBatch(
  histories: (History | number[])[],
  start: Date | undefined,
  snapshot: Date,
  timesByDate?: ReadonlyMap<string, number>
) {
  const batch = plannerBatch('replay_tokens')
  if (!batch || histories.length > 10000) return null
  const seconds = (date: Date) => Math.floor(date.getTime() / 1000)
  const now = seconds(snapshot)
  if (!Number.isFinite(now) || (start && !Number.isFinite(start.getTime())))
    return null
  const offsets = new Uint32Array(histories.length + 1)
  const times: number[] = []
  for (const [i, history] of histories.entries()) {
    for (const hit of history) {
      let time: number
      if (typeof hit === 'number') {
        time = hit
      } else {
        if (hit.damageType === 'Bomb' || !hit.startedOn) continue
        if (typeof hit.startedOn !== 'string') return null
        time = Math.floor(
          (timesByDate?.get(hit.startedOn) ??
            new Date(hit.startedOn).getTime()) / 1000
        )
      }
      if (!Number.isInteger(time) || times.length >= 200000) return null
      times.push(time)
    }
    offsets[i + 1] = times.length
  }
  try {
    const result = batch(
      offsets,
      Float64Array.from(times),
      start && seconds(start),
      now
    )
    if (
      !(result instanceof Float64Array) ||
      result.length !== histories.length * 2
    )
      return null
    for (let i = 0; i < histories.length; i++) {
      const bank = result[2 * i]!
      const next = result[2 * i + 1]!
      if (
        !Number.isInteger(bank) ||
        bank < 0 ||
        bank > MAX_TOKENS ||
        !Number.isInteger(next) ||
        next < 0 ||
        next >= tick ||
        (next && (bank === MAX_TOKENS || offsets[i] === offsets[i + 1]))
      )
        return null
    }
    return result
  } catch {
    return null
  }
}

/** Owned whole-second buckets. Only the scalar fallback needs a JS sort. */
export function replayTokenBanks(
  histories: number[][],
  start: Date | undefined,
  snapshot: Date
) {
  const result = replayTokenBatch(histories, start, snapshot)
  const now = Math.floor(snapshot.getTime() / 1000)
  return histories.map((hits, i) => {
    if (!result) {
      const replay = hits.length
        ? replaySortedBattles(
            hits.sort((a, b) => a - b),
            start,
            now
          )
        : calculateTokenAvailability([], start, snapshot)
      return {
        available: replay.tokensAvailable,
        nextRegenAt:
          replay.tokensAvailable >= MAX_TOKENS
            ? null
            : (replay.tokenStatus.refreshTime + tick) * 1000
      }
    }
    const available = result[2 * i]!
    // Saved hits are bounded by the snapshot. Zero at a tick means a full
    // interval, but an empty, uncapped bank still runs from season start.
    const next = hits.length
      ? now + (result[2 * i + 1] || tick)
      : start
        ? Math.floor(start.getTime() / 1000) + tick
        : now + tick
    return {
      available,
      nextRegenAt: available >= MAX_TOKENS ? null : next * 1000
    }
  })
}

// All players without hits share the empty history. Each simulation owns its state.
export function prepareTokenReplay(
  rows: Row[],
  start: Date | undefined,
  snapshot: Date,
  timesByDate?: ReadonlyMap<string, number>
) {
  const index = new Map<string, number>()
  const histories: History[] = [[]]
  for (const row of rows) {
    let i = index.get(row.userId)
    if (i === undefined) {
      i = histories.push([]) - 1
      index.set(row.userId, i)
    }
    histories[i]!.push({
      displayName: row.displayName ?? '',
      damageType: row.damageType === 'Bomb' ? 'Bomb' : 'Battle',
      startedOn: row.startedOn
    })
  }
  const result = replayTokenBatch(histories, start, snapshot, timesByDate)
  const states = histories.map((history, i) => {
    const { tokensAvailable, tokenNextSeconds } = result
      ? {
          tokensAvailable: result[2 * i]!,
          tokenNextSeconds: result[2 * i + 1] || null
        }
      : getTokenAvailability(null, history, start, snapshot)
    const next =
      typeof tokenNextSeconds === 'number' && Number.isFinite(tokenNextSeconds)
        ? Math.max(0, Math.floor(tokenNextSeconds))
        : tick
    return {
      available: Math.max(0, Math.min(MAX_TOKENS, Math.floor(tokensAvailable))),
      nextRegenAt:
        tokensAvailable >= MAX_TOKENS ? null : snapshot.getTime() + next * 1000
    }
  })
  return (playerId: string) => ({ ...states[index.get(playerId) ?? 0]! })
}
