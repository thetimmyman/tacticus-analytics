import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'
import { lineupMissing, packOwnership } from '../meta/lineup-ownership.ts'

interface Candidate {
  team_hash: string
  lineup: number | null
  damage_avg: number | null
}

interface Request<T> {
  member: number
  templates: T[]
  usedHash: string
}

export function selectTemplates<T extends Candidate>(
  requests: Request<T>[],
  lineups: string[][],
  rosters: Set<string>[]
) {
  const choices = batchChoices(requests, lineups, rosters)
  if (choices) return choices

  const missing = lineupMissing(lineups, rosters)
  return requests.map(({ templates, usedHash, member }) => {
    const usedTemplate = templates.find((t) => t.team_hash === usedHash)
    let bestFieldable: T | null = usedTemplate ?? null
    for (const t of templates) {
      if (t.lineup == null || t.damage_avg == null || missing(t.lineup, member))
        continue
      if (!bestFieldable || t.damage_avg > (bestFieldable.damage_avg ?? 0))
        bestFieldable = t
    }
    return { usedTemplate, bestFieldable }
  })
}

function batchChoices<T extends Candidate>(
  requests: Request<T>[],
  lineups: string[][],
  rosters: Set<string>[]
) {
  const batch = plannerBatch('officer_choices')
  if (!batch || requests.length > 100_000) return null
  const work = requests.reduce((sum, r) => sum + r.templates.length, 0)
  if (work < 8192 || work > 2_000_000) return null

  // Share each ordered encounter/rarity bucket across members.
  const starts = new Map<T[], number>()
  let size = 0
  for (const { templates } of requests) {
    if (starts.has(templates)) continue
    starts.set(templates, size)
    size += templates.length
  }
  if (size > work / 4) return null
  const ownership = packOwnership(lineups, rosters)
  if (!ownership) return null
  const ids = new Map<string, number>()
  const id = (hash: string) => {
    if (!ids.has(hash)) ids.set(hash, ids.size)
    return ids.get(hash)!
  }
  const pairs = new Uint32Array(size * 2)
  const damage = new Float64Array(size)
  for (const [rows, start] of starts) {
    for (const [i, t] of rows.entries()) {
      if (t.damage_avg != null && !Number.isFinite(t.damage_avg)) return null
      pairs[2 * (start + i)] = id(t.team_hash)
      pairs[2 * (start + i) + 1] = (t.lineup ?? -1) + 1
      damage[start + i] = t.damage_avg ?? NaN
    }
  }
  const queries = new Uint32Array(requests.length * 4)
  for (const [i, r] of requests.entries()) {
    queries.set(
      [starts.get(r.templates)!, r.templates.length, r.member, id(r.usedHash)],
      4 * i
    )
  }
  try {
    const result = batch(...ownership, pairs, damage, queries)
    if (
      !(result instanceof Uint32Array) ||
      result.length !== requests.length * 2
    )
      return null
    const choices = []
    for (const [i, r] of requests.entries()) {
      const used = result[2 * i]!
      const best = result[2 * i + 1]!
      if (
        used > r.templates.length ||
        best > r.templates.length ||
        (used && (!best || r.templates[used - 1]?.team_hash !== r.usedHash))
      )
        return null
      const usedTemplate = r.templates[used - 1]
      const bestFieldable = r.templates[best - 1] ?? null
      if (
        best &&
        best !== used &&
        (bestFieldable?.lineup == null || bestFieldable.damage_avg == null)
      )
        return null
      choices.push({ usedTemplate, bestFieldable })
    }
    return choices
  } catch {
    return null
  }
}
