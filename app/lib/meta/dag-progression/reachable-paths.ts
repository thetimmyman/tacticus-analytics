import type { SolverWasmModule } from '../../../../packages/solver-core/src/wasmLoader'
import type { DagEdgeRow, TeamEntry } from './types'
import { normalizeUnitName, type progressionScores } from './scores.ts'
import { MIN_CHOICE_TEAMS, type progressionChoices } from './choices.ts'

export function compareTeams(a: TeamEntry, b: TeamEntry) {
  if (b.damageP90 !== a.damageP90) return b.damageP90 - a.damageP90
  return a.team_hash.localeCompare(b.team_hash)
}

export type Row = TeamEntry & { units: Map<string, string> }

export function singleSwap(from: Row, to: Row): DagEdgeRow | null {
  if (from.units.size !== to.units.size) return null
  let removed: string | undefined
  for (const [key, name] of from.units) {
    if (to.units.has(key)) continue
    if (removed) return null
    removed = name
  }
  if (!removed) return null
  for (const [key, name] of to.units) {
    if (!from.units.has(key))
      return {
        from_team_hash: from.team_hash,
        to_team_hash: to.team_hash,
        swapped_out: removed,
        swapped_in: name,
        from_damage_p90: from.damageP90,
        to_damage_p90: to.damageP90,
        damage_gain: to.damageP90 - from.damageP90
      }
  }
  return null
}

export function reachablePaths(
  teams: TeamEntry[],
  units: string[][],
  choices: NonNullable<ReturnType<typeof progressionChoices>>,
  scores: NonNullable<ReturnType<typeof progressionScores>>,
  run: SolverWasmModule['progression_paths'] | null
) {
  if (!run || teams.length < MIN_CHOICE_TEAMS) return null
  const groups = new Map<string | null, number[]>()
  for (const [i, team] of teams.entries()) {
    if (!choices.byGroup.get(team.metaTeam)?.low) continue
    const group = groups.get(team.metaTeam) ?? []
    group.push(i)
    groups.set(team.metaTeam, group)
  }
  const order: number[] = []
  for (const [key, group] of groups) {
    if (group.length < 2) continue
    const start = choices.byGroup.get(key)!.low
    group.sort((a, b) => compareTeams(teams[a]!, teams[b]!))
    for (const i of group) order.push(teams[i] === start ? -i - 1 : i + 1)
  }
  if (order.length < 64) return null
  // Reuse the signed score IDs and recover original spellings only on the path.
  function row(i: number): Row {
    const names = new Map<string, string>()
    for (const name of units[i]!) {
      const key = normalizeUnitName(name)
      if (key) names.set(key, name)
    }
    return { ...teams[i]!, units: names }
  }
  try {
    const targets = run(scores.rows, scores.damage, Int32Array.from(order))
    if (!(targets instanceof Uint32Array) || targets.length !== teams.length)
      return null
    const edges = new Map<string, DagEdgeRow>()
    for (let i = 0; i < targets.length; i++) {
      if (!targets[i]) continue
      const j = targets[i]! - 1
      const from = teams[i]!
      const to = teams[j]
      if (
        !to ||
        from.metaTeam !== to.metaTeam ||
        to.damageP90 <= from.damageP90
      )
        return null
      const edge = singleSwap(row(i), row(j))
      if (!edge) return null
      edges.set(from.team_hash, edge)
    }
    return edges
  } catch {
    return null
  }
}
