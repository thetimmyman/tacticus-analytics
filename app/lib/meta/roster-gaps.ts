import type { SolverWasmModule } from '@/packages/solver-core/src/wasmLoader'

type Batch = SolverWasmModule['roster_gaps']
type Teams = Map<string, { team_composition: string; damage_p90: number }[]>

export function shouldBatchGaps(teams: Teams) {
  if (teams.size > 32) return false
  let count = 0
  for (const rows of teams.values()) count += rows.length
  return count >= 64
}
interface RosterGap {
  hero_name: string
  appears_in_meta_teams: number
  damage_boost_potential: number
  boss_types: string[]
}

export function parseHeroesFromComposition(composition: string): {
  heroes: string[]
  mow: string | null
} {
  if (!composition) return { heroes: [], mow: null }
  const parts = composition.split(' + ')
  const herosPart = parts[0] || ''
  const mow = parts[1]?.trim() || null
  const heroes = herosPart
    .split(', ')
    .map((h) => h.trim())
    .filter(Boolean)
    .sort()
  return { heroes, mow }
}

/** Stripped so "Black Abaddon" matches "Abaddon". */
const HERO_PREFIXES_TO_STRIP = ['black', 'shadowkeeper', 'tzeentchian']

export function rosterGaps(
  bossesFought: string[],
  topTeamsByBoss: Teams,
  playerHeroes: Set<string>,
  normalizeHeroName: (name: string) => string,
  run: Batch | null
): RosterGap[] {
  function getBaseHeroName(name: string): string {
    const normalized = normalizeHeroName(name)

    for (const prefix of HERO_PREFIXES_TO_STRIP) {
      if (normalized.startsWith(prefix) && normalized.length > prefix.length) {
        return normalized.slice(prefix.length)
      }
    }

    return normalized
  }

  /** Exact normalized name, or either side's prefix-stripped base name. */
  function playerHasHero(
    metaHeroName: string,
    playerHeroesNormalized: Set<string>,
    playerBaseNames: Set<string>
  ): boolean {
    const metaNormalized = normalizeHeroName(metaHeroName)
    const metaBase = getBaseHeroName(metaHeroName)

    if (playerHeroesNormalized.has(metaNormalized)) {
      return true
    }

    if (playerHeroesNormalized.has(metaBase)) {
      return true
    }

    if (playerBaseNames.has(metaNormalized)) {
      return true
    }

    if (playerBaseNames.has(metaBase)) {
      return true
    }

    return false
  }
  const playerHeroesNormalized = new Set<string>()
  const playerBaseNames = new Set<string>()
  for (const heroName of playerHeroes) {
    playerHeroesNormalized.add(normalizeHeroName(heroName))
    playerBaseNames.add(getBaseHeroName(heroName))
  }

  if (run && bossesFought.length <= 32 && shouldBatchGaps(topTeamsByBoss)) {
    try {
      const gaps = batchGaps(
        bossesFought,
        topTeamsByBoss,
        (unit) => playerHasHero(unit, playerHeroesNormalized, playerBaseNames),
        run
      )
      if (gaps) return gaps
    } catch {
      // Older bundles and failed batches retain the original calculation.
    }
  }
  const heroMetaUsage = new Map<
    string,
    { count: number; bosses: Set<string>; totalDamageBoost: number }
  >()

  for (const boss of bossesFought) {
    const topMetaTeams = topTeamsByBoss.get(boss) || []

    for (const metaTeam of topMetaTeams) {
      const parsed = parseHeroesFromComposition(metaTeam.team_composition)
      const allUnits = [...parsed.heroes, parsed.mow].filter(
        Boolean
      ) as string[]

      for (const unit of allUnits) {
        if (playerHasHero(unit, playerHeroesNormalized, playerBaseNames))
          continue

        if (!heroMetaUsage.has(unit)) {
          heroMetaUsage.set(unit, {
            count: 0,
            bosses: new Set(),
            totalDamageBoost: 0
          })
        }
        const data = heroMetaUsage.get(unit)!
        data.count++
        data.bosses.add(boss)
        data.totalDamageBoost += metaTeam.damage_p90
      }
    }
  }

  return Array.from(heroMetaUsage.entries())
    .map(([hero, data]) => ({
      hero_name: hero,
      appears_in_meta_teams: data.count,
      damage_boost_potential: Math.round(data.totalDamageBoost / data.count),
      boss_types: Array.from(data.bosses)
    }))
    .sort((a, b) => b.appears_in_meta_teams - a.appears_in_meta_teams)
    .slice(0, 10)
}

// IDs follow first missing appearance. Boss bits follow request order.
function batchGaps(
  bosses: string[],
  teams: Teams,
  owns: (unit: string) => boolean,
  run: NonNullable<Batch>
): RosterGap[] | null {
  const names: string[] = []
  const ids = new Map<string, number>()
  const lineups = new Map<string, number[]>()
  const indices: number[] = []
  const damage: number[] = []
  for (const [bossIndex, boss] of bosses.entries()) {
    for (const team of teams.get(boss) ?? []) {
      if (!Number.isFinite(team.damage_p90)) return null
      let lineup = lineups.get(team.team_composition)
      if (!lineup) {
        lineup = []
        const { heroes, mow } = parseHeroesFromComposition(
          team.team_composition
        )
        if (mow) heroes.push(mow)
        for (const name of heroes) {
          let id = ids.get(name)
          if (id === undefined) {
            id = owns(name) ? -1 : names.push(name) - 1
            ids.set(name, id)
          }
          if (id >= 0) lineup.push(id)
        }
        lineups.set(team.team_composition, lineup)
      }
      for (const id of lineup) {
        indices.push(id, bossIndex)
        damage.push(team.damage_p90)
      }
    }
  }
  if (!names.length) return []
  const result = run(
    Uint32Array.from(indices),
    Float64Array.from(damage),
    names.length
  )
  if (result.length !== 4 * Math.min(10, names.length)) return null
  const gaps: RosterGap[] = []
  for (let i = 0; i < result.length; i += 4) {
    const id = result[i]!,
      count = result[i + 1]!,
      total = result[i + 2]!,
      mask = result[i + 3]!
    const name = names[id]
    if (
      !name ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > damage.length ||
      !Number.isFinite(total) ||
      !Number.isInteger(mask) ||
      mask < 1 ||
      mask >= 2 ** bosses.length
    )
      return null
    gaps.push({
      hero_name: name,
      appears_in_meta_teams: count,
      damage_boost_potential: Math.round(total / count),
      boss_types: bosses.filter((_, index) => mask & (1 << index))
    })
  }
  return gaps
}
