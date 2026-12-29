import type { SolverWasmModule } from '../../../../packages/solver-core/src/wasmLoader'
import type { HeroScoreEntry, TeamEntry } from './types'
import { MIN_CHOICE_TEAMS } from './choices.ts'

const NON_ALPHANUMERIC_PATTERN = /[^a-z0-9]/g
export const normalizeUnitName = (value: string): string =>
  value.trim().toLowerCase().replace(NON_ALPHANUMERIC_PATTERN, '')

type Scores = Map<string, HeroScoreEntry>

export function progressionScores(
  teams: TeamEntry[],
  units: string[][],
  heroCounts: number[],
  find: (name: string) => unknown,
  run: SolverWasmModule['progression_scores'] | null
) {
  if (!run || teams.length < MIN_CHOICE_TEAMS || teams.length > 10000)
    return null
  const groups = new Map<string | null, number>()
  const ids = new Map<string, number>()
  // Ownership depends on the original name even when score keys collide.
  const packed = new Map<string, number>()
  const rows = new Int32Array(teams.length * 7)
  const damage = new Float64Array(teams.length)
  let owned = false
  for (const [i, team] of teams.entries()) {
    const names = units[i]
    if (!names || names.length > 6 || !Number.isFinite(team.damageP90))
      return null
    const group = groups.get(team.metaTeam) ?? groups.size + 1
    groups.set(team.metaTeam, group)
    rows[i * 7] = group
    damage[i] = team.damageP90
    for (const [j, name] of names.entries()) {
      let id = packed.get(name)
      if (id === undefined) {
        const key = normalizeUnitName(name)
        if (!key) continue
        id = ids.get(key) ?? ids.size + 1
        ids.set(key, id)
        if (!find(name)) id = -id
        else owned = true
        packed.set(name, id)
      }
      rows[i * 7 + j + 1] = id
    }
  }
  const global: Scores = new Map()
  const byGroup = new Map<string | null, Scores>()
  for (const key of groups.keys()) byGroup.set(key, new Map())
  try {
    const out = run(rows, damage)
    if (
      !(out instanceof Float64Array) ||
      out.length % 3 ||
      Boolean(out.length) !== owned
    )
      return null
    for (let k = 0; k < out.length; k += 3) {
      const scope = out[k]!
      const slot = out[k + 1]!
      const score = out[k + 2]!
      const i = Math.floor(slot / 7)
      const j = (slot % 7) - 1
      const name = units[i]?.[j]
      if (
        !name ||
        !(rows[slot]! > 0) ||
        !Number.isFinite(score) ||
        (scope !== 0 && scope !== rows[i * 7])
      )
        return null
      const scores = scope === 0 ? global : byGroup.get(teams[i]!.metaTeam)!
      const key = normalizeUnitName(name)
      if (scores.has(key)) return null
      scores.set(key, { name, score, isMow: j === heroCounts[i] })
    }
  } catch {
    return null
  }

  function closest(
    names: string[],
    overlap: SolverWasmModule['progression_overlap'] | null
  ) {
    if (!overlap) return null
    const baseline = names
      .map((name) => ids.get(normalizeUnitName(name)) ?? 0)
      .filter(Boolean)
    try {
      return teams[overlap(rows, damage, Int32Array.from(baseline)) - 1] ?? null
    } catch {
      return null
    }
  }
  return { global, byGroup, closest, rows, damage }
}
