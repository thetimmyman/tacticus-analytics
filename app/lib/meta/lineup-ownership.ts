import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

// Unit IDs are local to this call. Only probe units mentioned by a lineup.
function ownershipBatch(
  name: 'lineup_missing' | 'lineup_summary',
  lineups: string[][],
  rosters: Set<string>[],
  prepared?: ReturnType<typeof packOwnership>
) {
  const batch = plannerBatch(name)
  if (!batch) return null
  const packed = prepared ?? packOwnership(lineups, rosters)
  if (!packed) return null
  try {
    const result = batch(...packed)
    return result instanceof Uint32Array ? result : null
  } catch {
    return null
  }
}

export function packOwnership(lineups: string[][], rosters: Set<string>[]) {
  return indexOwnership(lineups, rosters)?.packed ?? null
}

export function indexOwnership(lineups: string[][], rosters: Set<string>[]) {
  const width = rosters.length
  const cells = lineups.length * width
  if (!cells || cells > 1_000_000) return null
  const total = lineups.reduce((n, team) => n + team.length, 0)
  if (total * width > 6_000_000) return null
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
  return { ids, packed: [offsets, units, owned, width] as const }
}

function missing(team: string[], roster: Set<string>) {
  let count = 0
  for (const unit of team) if (!roster.has(unit)) count++
  return count
}

export function lineupMissing(lineups: string[][], rosters: Set<string>[]) {
  const fallback = (row: number, member: number) =>
    missing(lineups[row]!, rosters[member]!)
  const width = rosters.length
  const result = ownershipBatch('lineup_missing', lineups, rosters)
  if (!result || result.length !== lineups.length * width) return fallback
  for (let i = 0; i < result.length; i++)
    if (result[i]! > lineups[Math.floor(i / width)]!.length) return fallback
  return (row: number, member: number) => result[row * width + member]!
}

export function lineupSummary(
  lineups: string[][],
  rosters: Set<string>[],
  prepared?: ReturnType<typeof packOwnership>
) {
  const fallback = (row: number) => {
    let complete = 0
    let fewest: number | null = null
    for (const roster of rosters) {
      const count = missing(lineups[row]!, roster)
      if (!count) complete++
      if (fewest === null || count < fewest) fewest = count
    }
    return { complete, fewest }
  }
  const result = ownershipBatch('lineup_summary', lineups, rosters, prepared)
  if (!result || result.length !== lineups.length * 2) return fallback
  for (const [i, team] of lineups.entries()) {
    const complete = result[2 * i]!
    const fewest = result[2 * i + 1]!
    if (
      complete > rosters.length ||
      fewest > team.length ||
      complete > 0 !== (fewest === 0) ||
      (!team.length && complete !== rosters.length)
    )
      return fallback
  }
  return (row: number) => ({
    complete: result[2 * row]!,
    fewest: result[2 * row + 1]!
  })
}
