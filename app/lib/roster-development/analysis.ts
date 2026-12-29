import { lineupMissing } from '@/app/lib/meta/lineup-ownership'
import { parseTeamComposition } from '@/app/lib/meta/team-coverage'
import { normalizeIdentifier } from '@/app/lib/utils/normalize'

export interface MetaAtlasTeam {
  boss_type: string
  team_composition: string | null
  damage_p90: number | null
  damage_avg: number | null
  attack_count: number | null
  rarity?: string | null
  rarity_set?: string | null
  set_num?: number | null
  sub_boss_name?: string | null
  encounter_index?: number | null
}

interface UnitRank {
  hero_name: string
  appears_in_meta_teams: number
  measured_teams: number
  boss_types: string[]
  priority_score: number | null
}

export interface RosterGap extends UnitRank {
  damage_boost_potential: number | null
}

export interface RosterPriority extends UnitRank {
  damage_potential: number | null
}

export interface BossCoverage {
  boss_type: string
  teams_analyzed: number
  /** All units on a single roster. */
  teams_available: number
  /** All units somewhere in the sample, including split ownership. */
  teams_covered: number
  coverage_pct: number
}

export interface TeamRecommendation extends Omit<
  MetaAtlasTeam,
  'team_composition' | 'boss_type'
> {
  composition: string
  missing_units: string[]
  fewest_missing: number | null
  complete_rosters: number
}

export interface BossRecommendations {
  boss_type: string
  lineups: TeamRecommendation[]
  available_teams: TeamRecommendation[]
  close_teams: TeamRecommendation[]
  coverage_pct: number
}

export interface AnalyzeRosterOptions {
  teams: MetaAtlasTeam[]
  roster: Set<string>
  memberRosters?: Set<string>[]
  canonicalNameByNormalized?: Map<string, string>
  maxRecommendationsPerBoss?: number
  maxCloseTeamsPerBoss?: number
}

export interface AnalyzeRosterResult {
  gaps: RosterGap[]
  development_priorities: RosterPriority[]
  coverage_by_boss: BossCoverage[]
  recommendations_by_boss: BossRecommendations[]
  meta_teams_analyzed: number
}

export const normalizeUnitName = (value: string) => normalizeIdentifier(value)
export { parseTeamComposition }

interface UnitSample {
  name: string
  owned: boolean
  appearances: number
  bosses: Set<string>
  total: number
  measured: number
}

function rankedUnits(samples: Map<string, UnitSample>) {
  const gaps: RosterGap[] = []
  const development: RosterPriority[] = []
  for (const sample of samples.values()) {
    const rank = {
      hero_name: sample.name,
      appears_in_meta_teams: sample.appearances,
      measured_teams: sample.measured,
      boss_types: [...sample.bosses],
      priority_score: sample.measured ? Math.round(sample.total) : null
    }
    // These legacy field names represent mean lineup benchmarks, never predicted gains.
    const mean = sample.measured
      ? Math.round(sample.total / sample.measured)
      : null
    if (sample.owned) development.push({ ...rank, damage_potential: mean })
    else gaps.push({ ...rank, damage_boost_potential: mean })
  }
  const sort = (a: UnitRank, b: UnitRank) =>
    (b.priority_score ?? -1) - (a.priority_score ?? -1) ||
    b.appears_in_meta_teams - a.appears_in_meta_teams ||
    a.hero_name.localeCompare(b.hero_name)
  return {
    gaps: gaps.sort(sort),
    development_priorities: development.sort(sort)
  }
}

function byBenchmark(a: TeamRecommendation, b: TeamRecommendation) {
  return (
    (b.damage_p90 ?? -1) - (a.damage_p90 ?? -1) ||
    (b.damage_avg ?? -1) - (a.damage_avg ?? -1)
  )
}

export function analyzeRoster({
  teams,
  roster,
  memberRosters = roster.size ? [roster] : [],
  canonicalNameByNormalized,
  maxRecommendationsPerBoss = 3,
  maxCloseTeamsPerBoss = 3
}: AnalyzeRosterOptions): AnalyzeRosterResult {
  const canonical = (unit: string) =>
    canonicalNameByNormalized?.get(normalizeUnitName(unit)) ?? unit.trim()
  const samples = new Map<string, UnitSample>()
  const lineupsByBoss = new Map<string, TeamRecommendation[]>()
  const requirements: string[][] = []
  const rows: TeamRecommendation[] = []

  for (const team of teams) {
    if (!team.team_composition) continue
    const parsed = parseTeamComposition(team.team_composition)
    const heroes = new Map<string, string>()
    for (const hero of parsed.heroes) {
      const name = canonical(hero)
      const key = normalizeUnitName(name)
      if (key) heroes.set(key, name)
    }
    if (!heroes.size) continue
    const name = parsed.mow ? canonical(parsed.mow) : ''
    const machineKey = normalizeUnitName(name)
    const machine = machineKey && !heroes.has(machineKey) ? name : null
    const units = new Map(heroes)
    if (machine) units.set(machineKey, machine)

    const missing: string[] = []
    const metric = team.damage_p90 ?? team.damage_avg
    if (memberRosters.length) {
      for (const [key, name] of units) {
        const sample = samples.get(key) ?? {
          name,
          owned: roster.has(key),
          appearances: 0,
          bosses: new Set<string>(),
          total: 0,
          measured: 0
        }
        if (!sample.owned) missing.push(name)
        sample.appearances++
        sample.bosses.add(team.boss_type)
        if (metric != null) {
          sample.total += metric
          sample.measured++
        }
        samples.set(key, sample)
      }
    }

    const lineups = lineupsByBoss.get(team.boss_type) ?? []
    const row: TeamRecommendation = {
      composition:
        [...heroes.values()].join(', ') + (machine ? ' + ' + machine : ''),
      damage_p90: team.damage_p90,
      damage_avg: team.damage_avg,
      attack_count: team.attack_count,
      rarity: team.rarity ?? null,
      rarity_set: team.rarity_set ?? null,
      set_num: team.set_num ?? null,
      encounter_index: team.encounter_index ?? null,
      sub_boss_name: team.sub_boss_name ?? null,
      complete_rosters: 0,
      fewest_missing: null,
      missing_units: missing
    }
    requirements.push([...units.keys()])
    rows.push(row)
    lineups.push(row)
    lineupsByBoss.set(team.boss_type, lineups)
  }
  const missingCount = lineupMissing(requirements, memberRosters)
  for (const [i, row] of rows.entries()) {
    for (let j = 0; j < memberRosters.length; j++) {
      const absent = missingCount(i, j)
      if (!absent) row.complete_rosters++
      if (row.fewest_missing === null || absent < row.fewest_missing)
        row.fewest_missing = absent
    }
  }
  const coverage: BossCoverage[] = []
  const recommendations: BossRecommendations[] = []
  for (const [boss_type, lineups] of lineupsByBoss) {
    lineups.sort(byBenchmark)
    const available = lineups.filter((row) => row.complete_rosters > 0)
    const close = lineups
      .filter((row) => row.fewest_missing === 1 || row.fewest_missing === 2)
      .sort(
        (a, b) =>
          (a.fewest_missing ?? 0) - (b.fewest_missing ?? 0) || byBenchmark(a, b)
      )
    const coverage_pct = Math.round((100 * available.length) / lineups.length)
    coverage.push({
      boss_type,
      teams_analyzed: lineups.length,
      teams_available: available.length,
      teams_covered: lineups.filter(
        (row) => row.fewest_missing !== null && !row.missing_units.length
      ).length,
      coverage_pct
    })
    recommendations.push({
      boss_type,
      lineups,
      available_teams: available.slice(0, maxRecommendationsPerBoss),
      close_teams: close.slice(0, maxCloseTeamsPerBoss),
      coverage_pct
    })
  }
  const byCoverage = (
    a: BossRecommendations | BossCoverage,
    b: BossRecommendations | BossCoverage
  ) => a.coverage_pct - b.coverage_pct || a.boss_type.localeCompare(b.boss_type)
  return {
    ...rankedUnits(samples),
    coverage_by_boss: coverage.sort(byCoverage),
    recommendations_by_boss: recommendations.sort(byCoverage),
    meta_teams_analyzed: rows.length
  }
}
