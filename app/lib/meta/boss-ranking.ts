import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

export function eligibleBossRanking(count: number, live = false) {
  return count >= (live ? 4096 : 16384) && count <= 100_000
}

interface Benchmark {
  damage_p90: number | null
  damage_avg: number | null
}

/** Live recommendations take a P90-only prefix. Rosters rank every lineup. */
export function rankBossGroups<T extends Benchmark>(
  groups: T[][],
  count: number,
  liveLimit?: number
): T[][] | null {
  if (
    !eligibleBossRanking(count, liveLimit !== undefined) ||
    groups.length > 512 ||
    count < groups.length * 2048
  )
    return null
  const limit = liveLimit ?? count
  if (!Number.isSafeInteger(limit) || limit <= 0) return null
  const rank = plannerBatch('atlas_rank')
  if (!rank) return null
  try {
    const sizes = Uint32Array.from(groups, (group) => group.length)
    const scores = new Float64Array(2 * count)
    let cursor = 0
    for (const group of groups) {
      for (const row of group) {
        scores[cursor++] =
          liveLimit === undefined ? (row.damage_p90 ?? -1) : row.damage_p90 || 0
        scores[cursor++] = liveLimit === undefined ? (row.damage_avg ?? -1) : 0
      }
    }
    const indices = rank(sizes, scores, Math.min(limit, count))
    if (!(indices instanceof Uint32Array)) return null
    const seen = new Uint8Array(count)
    const result: T[][] = []
    let offset = 0
    cursor = 0
    for (const group of groups) {
      const ordered: T[] = []
      const end = cursor + Math.min(limit, group.length)
      if (end > indices.length) return null
      while (cursor < end) {
        const index = indices[cursor++]!
        if (index < offset || index >= offset + group.length || seen[index])
          return null
        seen[index] = 1
        ordered.push(group[index - offset]!)
      }
      result.push(ordered)
      offset += group.length
    }
    return cursor === indices.length && offset === count ? result : null
  } catch {
    return null
  }
}
