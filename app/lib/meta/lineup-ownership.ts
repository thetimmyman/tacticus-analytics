import { plannerBatch } from '@tacticus/solver-core/wasmLoader'

// Unit IDs are local to this call. Only probe units mentioned by a lineup.
export function lineupMissing(lineups: string[][], rosters: Set<string>[]) {
  const fallback = (row: number, member: number) => {
    let count = 0
    for (const unit of lineups[row]!) if (!rosters[member]!.has(unit)) count++
    return count
  }
  const batch = plannerBatch('lineup_missing')
  const width = rosters.length
  const cells = lineups.length * width
  if (!batch || !cells || cells > 1_000_000) return fallback
  const total = lineups.reduce((n, team) => n + team.length, 0)
  if (total * width > 6_000_000) return fallback
  const offsets = new Uint32Array(lineups.length + 1)
  const units = new Uint32Array(total)
  const ids = new Map<string, number>()
  let cursor = 0
  for (const [i, team] of lineups.entries()) {
    for (const unit of team) {
      let id = ids.get(unit)
      if (id === undefined) {
        id = ids.size
        ids.set(unit, id)
      }
      units[cursor++] = id
    }
    offsets[i + 1] = cursor
  }
  const owned = new Uint8Array(ids.size * width)
  for (const [unit, id] of ids) {
    for (let j = 0; j < width; j++)
      owned[id * width + j] = Number(rosters[j]!.has(unit))
  }
  try {
    const result = batch(offsets, units, owned, width)
    if (!(result instanceof Uint32Array) || result.length !== cells)
      return fallback
    for (let i = 0; i < cells; i++)
      if (result[i]! > lineups[Math.floor(i / width)]!.length) return fallback
    return (row: number, member: number) => result[row * width + member]!
  } catch {
    return fallback
  }
}
