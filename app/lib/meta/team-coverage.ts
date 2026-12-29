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
