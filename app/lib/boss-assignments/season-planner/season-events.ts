import {
  plannerBatch,
  type SolverWasmModule
} from '../../../../packages/solver-core/src/wasmLoader.ts'
import type { PlannerOptions, PlannerPlayer } from './planner-engine.ts'

type Player = Pick<PlannerPlayer, 'playerId' | 'sessionsAt'>
type Window = Pick<PlannerOptions, 'snapshotAt' | 'seasonEndAt'>
type Run = NonNullable<SolverWasmModule['season_events']>
type SeasonEvent = { at: number; playerId: string; nextAt: number }

export function batchEvents(
  players: Player[],
  options: Window,
  size: number,
  run: Run
): SeasonEvent[] | null {
  // Stable player order also retains input order for locale-equivalent ids.
  const ordered = [...players].sort((a, b) =>
    a.playerId.localeCompare(b.playerId)
  )
  if (new Set(ordered.map((p) => p.playerId)).size !== players.length)
    return null
  const rows = new Float64Array(size * 2)
  const { snapshotAt, seasonEndAt } = options
  let offset = 0
  let expected = 0
  for (const [i, player] of ordered.entries()) {
    for (const at of player.sessionsAt) {
      const time = Math.trunc(at)
      if (time >= snapshotAt && time < seasonEndAt) expected++
      rows[offset++] = i
      rows[offset++] = at
    }
  }
  if (!expected) return []
  const output = run(rows, players.length, snapshotAt, seasonEndAt)
  if (output.length !== expected * 3) return null
  const events: SeasonEvent[] = []
  let previous = snapshotAt
  for (let i = 0; i < output.length; i += 3) {
    const player = ordered[output[i]!]
    const at = output[i + 1]!
    const nextAt = output[i + 2]!
    if (
      !player ||
      !Number.isInteger(at) ||
      !(
        at >= previous &&
        at < seasonEndAt &&
        nextAt >= at &&
        nextAt <= seasonEndAt
      )
    )
      return null
    events.push({ at, playerId: player.playerId, nextAt })
    previous = at
  }
  return events
}

export function seasonEvents(
  players: Player[],
  options: Window,
  run = plannerBatch('season_events')
): SeasonEvent[] {
  if (run && players.length <= 1024) {
    const size = players.reduce((n, p) => n + p.sessionsAt.length, 0)
    if (size >= 256 && size <= 200_000) {
      try {
        const result = batchEvents(players, options, size, run)
        if (result) return result
      } catch {
        // Keep scheduling available with older or unavailable solver builds.
      }
    }
  }
  type Event = { at: number; playerId: string; sessionIndex: number }
  const events: Event[] = []
  const sessionsByPlayer = new Map<string, number[]>()

  players.forEach((player) => {
    const sessions = [...player.sessionsAt]
      .map((ms) => Math.trunc(ms))
      .filter(
        (ms) =>
          Number.isFinite(ms) &&
          ms >= options.snapshotAt &&
          ms < options.seasonEndAt
      )
      .sort((a, b) => a - b)

    sessionsByPlayer.set(player.playerId, sessions)
    sessions.forEach((at, idx) => {
      events.push({ at, playerId: player.playerId, sessionIndex: idx })
    })
  })

  events.sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at
    return a.playerId.localeCompare(b.playerId)
  })
  return events.map(({ at, playerId, sessionIndex }) => ({
    at,
    playerId,
    nextAt:
      sessionsByPlayer.get(playerId)?.[sessionIndex + 1] ?? options.seasonEndAt
  }))
}

// Spending changes the clock phase, so batch only the invariant part of each
// interval. Resolve the live bank after earlier attacks have actually landed.
export function spendWindows(
  events: Pick<SeasonEvent, 'at' | 'nextAt'>[],
  settings: PlannerOptions['stamina'],
  run = plannerBatch('spend_windows')
): Float64Array | null {
  if (
    !run ||
    events.length < 256 ||
    events.length > 200_000 ||
    settings.amountPerTick !== 1 ||
    !Number.isSafeInteger(settings.max) ||
    settings.max < 1 ||
    settings.max > 100 ||
    !Number.isSafeInteger(settings.regenerationSeconds) ||
    settings.regenerationSeconds < 1
  )
    return null
  const tick = settings.regenerationSeconds * 1000
  try {
    const rows = new Float64Array(events.length * 2)
    for (let i = 0; i < events.length; i++) {
      rows[i * 2] = events[i]!.at
      rows[i * 2 + 1] = events[i]!.nextAt
    }
    const out = run(rows, tick, settings.max)
    if (out.length !== rows.length) return null
    for (let i = 0; i < out.length; i += 2) {
      const hold = out[i]!
      const cutoff = out[i + 1]!
      if (
        !Number.isSafeInteger(hold) ||
        hold > settings.max ||
        !Number.isSafeInteger(cutoff) ||
        cutoff < rows[i]! ||
        cutoff >= rows[i]! + tick ||
        cutoff + (settings.max - hold) * tick !== rows[i + 1]!
      )
        return null
    }
    return out
  } catch {
    return null
  }
}

export function windowSpend(
  windows: Float64Array,
  index: number,
  state: PlannerPlayer['tokenState'],
  at: number,
  tick: number
) {
  const { available, nextRegenAt } = state
  if (
    nextRegenAt !== null &&
    (!Number.isSafeInteger(nextRegenAt) ||
      nextRegenAt <= at ||
      nextRegenAt > at + tick)
  )
    return null
  const extra = nextRegenAt !== null && nextRegenAt <= windows[index * 2 + 1]!
  const hold = windows[index * 2]! - Number(extra)
  return {
    required: Math.max(0, available - Math.max(0, hold)),
    unavoidableWaste: available > 0 && hold < 0
  }
}
