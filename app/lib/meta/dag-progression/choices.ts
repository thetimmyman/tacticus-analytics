import type { TeamEntry } from './types'
import type { SolverWasmModule } from '../../../../packages/solver-core/src/wasmLoader'

export const MIN_CHOICE_TEAMS = 256

export function progressionChoices(
  teams: TeamEntry[],
  units: string[][],
  find: (name: string) => unknown,
  run: SolverWasmModule['progression_choices'] | null
) {
  if (!run || teams.length < MIN_CHOICE_TEAMS || teams.length > 10000)
    return null
  const groups = new Map<string | null, number>()
  const ownership = new Map<string, number>()
  const rows = new Uint32Array(teams.length * 7)
  const damage = new Float64Array(teams.length)
  for (const [i, team] of teams.entries()) {
    const names = units[i]
    if (!names || names.length > 6 || !Number.isFinite(team.damageP90))
      return null
    const group = groups.get(team.metaTeam) ?? groups.size
    groups.set(team.metaTeam, group)
    rows[i * 7] = group
    damage[i] = team.damageP90
    let slot = i * 7
    for (const name of names) {
      let flag = ownership.get(name)
      if (flag === undefined) {
        flag = find(name) ? 2 : 1
        ownership.set(name, flag)
      }
      rows[++slot] = flag
    }
  }
  try {
    const out = run(rows, damage)
    if (
      out.length !== 1 + groups.size * 3 ||
      out.some((index) => index > teams.length)
    )
      return null
    const byGroup = new Map<
      string | null,
      { target: TeamEntry; low: TeamEntry | null; high: TeamEntry | null }
    >()
    for (const [key, id] of groups) {
      const start = 1 + id * 3
      const target = teams[out[start]! - 1]
      const low = teams[out[start + 1]! - 1] ?? null
      const high = teams[out[start + 2]! - 1] ?? null
      if (
        !target ||
        target.metaTeam !== key ||
        Boolean(low) !== Boolean(high) ||
        (low && low.metaTeam !== key) ||
        (high && high.metaTeam !== key)
      )
        return null
      byGroup.set(key, { target, low, high })
    }
    return { byGroup, topOwned: teams[out[0]! - 1] ?? null }
  } catch {
    return null
  }
}
