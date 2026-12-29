import { plannerBatch } from '../../../../packages/solver-core/src/wasmLoader.ts'
import type { HourlyAvailabilityResult } from './availability.ts'
import { generateSessions, pickSessionTemplates } from './sessions.ts'
import { sessionOffsets } from './time.ts'

const DAY = 86_400_000

// The planner consumes only epoch milliseconds at local whole hours. Keep
// template ranking, names and the member index on this side of the boundary.
export function guildSessions(
  ids: string[],
  availabilityFor: (id: string) => HourlyAvailabilityResult,
  window: {
    seasonStartAt: string
    seasonEndAt: string
    timeZone: string
    sessionsPerDay: number
  },
  run = plannerBatch('guild_sessions')
) {
  const maxPerDay = window.sessionsPerDay
  const templatesFor = (id: string) =>
    pickSessionTemplates({ windows: availabilityFor(id).windows, maxPerDay })
  const fallback = (id: string) =>
    generateSessions({ ...window, templates: templatesFor(id) })
      .map((s) => Date.parse(s.at))
      .filter(Number.isFinite)
  if (!run || ids.length < 2 || ids.length > 1024) return fallback
  const start = Date.parse(window.seasonStartAt)
  const end = Date.parse(window.seasonEndAt)
  const days = (end - start) / DAY
  if (
    !Number.isInteger(maxPerDay) ||
    maxPerDay < 1 ||
    maxPerDay > 3 ||
    !(days > 0 && days <= 32) ||
    ids.length * maxPerDay * days < 128
  )
    return fallback
  try {
    const offsets = sessionOffsets(start, end, window.timeZone)
    if (!offsets) return fallback
    const masks = Uint32Array.from(ids, (id) =>
      templatesFor(id).reduce((mask, t) => mask | (1 << t.hour), 0)
    )
    const output = run(masks, offsets, start, end)
    if (!(output instanceof Float64Array) || output.length < ids.length)
      return fallback

    // Cumulative ends precede the sorted times. Validate the entire index
    // before publishing any member's schedule, including empty edge days.
    const index = new Map<string, number[]>()
    let cursor = ids.length
    for (const [i, id] of ids.entries()) {
      const limit = ids.length + output[i]!
      if (
        !Number.isSafeInteger(limit) ||
        limit < cursor ||
        limit > output.length ||
        limit - cursor > (Math.ceil(days) + 3) * maxPerDay ||
        limit - cursor < (Math.floor(days) - 2) * maxPerDay
      )
        return fallback
      const times: number[] = []
      let previous = start
      while (cursor < limit) {
        const at = output[cursor++]!
        if (!Number.isSafeInteger(at) || at < previous || at >= end)
          return fallback
        times.push(at)
        previous = at
      }
      index.set(id, times)
    }
    if (cursor !== output.length) return fallback
    return (id: string) => index.get(id) ?? fallback(id)
  } catch {
    return fallback
  }
}
