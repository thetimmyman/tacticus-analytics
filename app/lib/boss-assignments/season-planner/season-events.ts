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
