import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '../init-node-solver'

export const ENCOUNTER_ROW_LIMIT = 1000

export type EncounterTimes = {
  startedOn: string | null
  completedOn: string | null
  timestamp: string | null
}

function timeMs(raw: string | null): number {
  if (!raw) return Number.NEGATIVE_INFINITY
  // Parse timestamps without allocating Date objects. Untyped query results
  // can still carry numeric milliseconds, which Date.parse would stringify.
  const ms = typeof raw === 'string' ? Date.parse(raw) : new Date(raw).getTime()
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY
}

function eventTimeMs(row: EncounterTimes): number {
  return timeMs(row.completedOn ?? row.timestamp ?? row.startedOn)
}

async function selectBatch<T extends EncounterTimes>(
  groups: T[][],
  snapshotMs: number
): Promise<(T | null)[] | null> {
  const size = groups.reduce((n, rows) => n + rows.length, 0)
  if (
    size < 256 ||
    groups.length > 2 ||
    groups.some((rows) => rows.length > ENCOUNTER_ROW_LIMIT)
  )
    return null
  try {
    if (!(await initNodeSolver())) return null
    const run = plannerBatch('as_of_encounters')
    if (!run) return null
    const times = new Float64Array(size * 2)
    const ends = new Uint32Array(groups.length)
    const eligible: boolean[] = []
    let offset = 0
    for (const [group, rows] of groups.entries()) {
      let hasCandidate = false
      for (const row of rows) {
        const event = row.completedOn ?? row.timestamp ?? row.startedOn
        const ms = timeMs(event)
        times[offset++] = ms
        // A future event is filtered before its start can break a tie.
        if (ms > snapshotMs) {
          times[offset++] = Number.NEGATIVE_INFINITY
          continue
        }
        hasCandidate = true
        times[offset++] = event === row.startedOn ? ms : timeMs(row.startedOn)
      }
      eligible.push(hasCandidate)
      ends[group] = offset / 2
    }

    if (!eligible.some(Boolean)) return groups.map(() => null)
    const indices = run(times, ends, snapshotMs)
    if (!(indices instanceof Uint32Array) || indices.length !== groups.length)
      return null
    const selected: (T | null)[] = []
    let begin = 0
    for (const [group, rows] of groups.entries()) {
      const index = indices[group]! - 1
      if (index < 0) {
        if (eligible[group]) return null
        selected.push(null)
      } else {
        const row = rows[index]
        if (!row || times[(begin + index) * 2]! > snapshotMs) return null
        selected.push(row)
      }
      begin += rows.length
    }
    return selected
  } catch {
    return null
  }
}

// The main determines the stage and loop, so only the two prime histories
// are available together. Keep each query's input order and row identity.
export async function selectAsOfEncounterRows<T extends EncounterTimes>(
  groups: T[][],
  snapshotMs: number
): Promise<(T | null)[]> {
  if (!Number.isFinite(snapshotMs)) return groups.map(() => null)
  const selected = await selectBatch(groups, snapshotMs)
  if (selected) return selected
  return groups.map(
    (rows) =>
      rows
        .filter((candidate) => eventTimeMs(candidate) <= snapshotMs)
        .sort((a, b) => {
          const byEvent = eventTimeMs(b) - eventTimeMs(a)
          if (byEvent !== 0) return byEvent
          return timeMs(b.startedOn) - timeMs(a.startedOn)
        })[0] ?? null
  )
}
