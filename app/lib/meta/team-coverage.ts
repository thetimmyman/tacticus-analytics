// Shared by the optimizer and Officer's Briefing; the Deno edge copy is pinned by fixture-parity tests.

export function parseTeamComposition(composition: string): {
  heroes: string[]
  mow: string | null
  units: string[]
} {
  const parts = composition.split(' + ')
  const heroPart = parts[0] ?? ''
  const mow = parts[1]?.trim() || null
  const heroes = heroPart
    .split(',')
    .map((hero) => hero.trim())
    .filter(Boolean)
  const units = mow ? [...heroes, mow] : [...heroes]
  return { heroes, mow, units }
}

/** Score 0-100; substring matching absorbs short-name vs catalog-name drift. */
export function calculateCoverage(
  teamHeroes: string[],
  roster: Set<string>,
  lookup?: (unit: string) => boolean
): { score: number; missing: string[] } {
  const missing: string[] = []
  let matched = 0

  for (const hero of teamHeroes) {
    if (lookup) {
      if (lookup(hero)) matched++
      else missing.push(hero)
      continue
    }
    const normalizedHero = hero.toLowerCase()
    let found = false
    for (const rosterHero of roster) {
      if (
        rosterHero.toLowerCase() === normalizedHero ||
        rosterHero.toLowerCase().includes(normalizedHero) ||
        normalizedHero.includes(rosterHero.toLowerCase())
      ) {
        found = true
        matched++
        break
      }
    }
    if (!found) {
      missing.push(hero)
    }
  }

  const total = teamHeroes.length
  return {
    score: total > 0 ? (matched / total) * 100 : 0,
    missing
  }
}

type CoverageBatch = (
  text: Uint16Array,
  ends: Uint32Array,
  owned: number
) => Uint8Array

export const MIN_COVERAGE_COMPARISONS = 4096

function packedMatches(names: string[], queries: string[], run: CoverageBatch) {
  const words = names.concat(queries)
  const size = words.reduce((sum, word) => sum + word.length, 0)
  if (size > 262144) return null
  // JS includes operates on UTF-16 code units, even for lone surrogates.
  const text = new Uint16Array(size)
  const ends = new Uint32Array(words.length)
  let offset = 0
  for (const [i, word] of words.entries()) {
    for (let j = 0; j < word.length; j++) text[offset++] = word.charCodeAt(j)
    ends[i] = offset
  }
  try {
    const flags = run(text, ends, names.length)
    return flags.length === queries.length &&
      flags.every((flag) => flag === 0 || flag === 1)
      ? flags
      : null
  } catch {
    return null
  }
}

/** Request-local membership, including names found only during upgrade scans. */
export function coverageIndex(
  roster: Set<string>,
  units: Iterable<string>,
  run: CoverageBatch | null
) {
  const names = Array.from(roster, (name) => name.toLowerCase())
  const matches = new Map<string, boolean>()
  if (run) {
    const queries = [
      ...new Set(Array.from(units, (unit) => unit.toLowerCase()))
    ]
    if (
      queries.length * names.length >= MIN_COVERAGE_COMPARISONS &&
      queries.length <= 4096
    ) {
      const flags = packedMatches(names, queries, run)
      if (flags)
        queries.forEach((query, i) => matches.set(query, flags[i] === 1))
    }
  }
  return (unit: string) => {
    const query = unit.toLowerCase()
    const cached = matches.get(query)
    if (cached !== undefined) return cached
    const found = names.some(
      (name) => name.includes(query) || query.includes(name)
    )
    matches.set(query, found)
    return found
  }
}

type Candidate = { team_composition: string | null; damage_p90: number | null }
type Compositions = ReadonlyMap<string, ReturnType<typeof parseTeamComposition>>
type SelectionBatch = (
  ends: Uint32Array,
  lineups: Uint32Array,
  damage: Float64Array,
  offsets: Uint32Array,
  units: Uint32Array,
  owned: Uint8Array,
  minimum: number,
  reuse: boolean
) => Uint32Array

// Packing mostly unique teams costs more than the indexed scan.
export function shouldBatchSelection(count: number, unique: number) {
  return count >= 512 && count <= 12500 && unique > 0 && count >= unique * 4
}

function packedSelection(
  groups: Candidate[][],
  compositions: Compositions,
  lookup: (unit: string) => boolean,
  minimum: number,
  reuse: boolean,
  run: SelectionBatch,
  count: number
) {
  const ids = new Map<string, number>()
  const keys = new Map<string, number>()
  const owned: number[] = []
  const units: number[] = []
  const offsets = [0]
  for (const [key, team] of compositions) {
    if (team.units.length > 64) return null
    keys.set(key, offsets.length)
    for (const unit of team.units) {
      const name = unit.toLowerCase()
      let id = ids.get(name)
      if (id === undefined) {
        id = owned.length
        ids.set(name, id)
        owned.push(Number(lookup(unit)))
      }
      units.push(id)
    }
    offsets.push(units.length)
  }
  const ends = new Uint32Array(groups.length)
  const lineups = new Uint32Array(count)
  const damage = new Float64Array(count)
  let pos = 0
  for (const [i, group] of groups.entries()) {
    for (const team of group) {
      if (team.team_composition && team.damage_p90) {
        lineups[pos] = keys.get(team.team_composition) ?? 0
        damage[pos] = team.damage_p90
      }
      pos++
    }
    ends[i] = pos
  }
  try {
    const result = run(
      ends,
      lineups,
      damage,
      Uint32Array.from(offsets),
      Uint32Array.from(units),
      Uint8Array.from(owned),
      minimum,
      reuse
    )
    if (!(result instanceof Uint32Array) || result.length !== groups.length)
      return null
    for (const [i, pick] of result.entries()) {
      const start = ends[i - 1] ?? 0
      if (pick && (start + pick > (ends[i] ?? 0) || !lineups[start + pick - 1]))
        return null
    }
    return Array.from(result)
  } catch {
    return null
  }
}

/** One-based picks in requested boss order. Zero means no eligible team. */
export function selectLineups(
  groups: Candidate[][],
  compositions: Compositions,
  lookup: (unit: string) => boolean,
  minimum: number,
  reuse: boolean,
  run: SelectionBatch | null
): number[] {
  const count = groups.reduce((n, g) => n + g.length, 0)
  if (run && shouldBatchSelection(count, compositions.size)) {
    const picks = packedSelection(
      groups,
      compositions,
      lookup,
      minimum,
      reuse,
      run,
      count
    )
    if (picks) return picks
  }
  const used = new Set<string>()
  return groups.map((group) => {
    let best = -1
    let pick = 0
    let winner: string[] = []
    for (const [i, team] of group.entries()) {
      if (!team.team_composition || !team.damage_p90) continue
      const units = compositions.get(team.team_composition)?.units
      if (!units || (!reuse && units.some((u) => used.has(u.toLowerCase()))))
        continue
      const score = units.length
        ? (units.filter(lookup).length / units.length) * 100
        : 0
      if (score < minimum) continue
      const weighted = score * 0.3 + (team.damage_p90 / 1000000) * 0.7
      if (weighted > best) {
        best = weighted
        pick = i + 1
        winner = units
      }
    }
    if (!reuse) for (const unit of winner) used.add(unit.toLowerCase())
    return pick
  })
}
