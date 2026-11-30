import type { MetaTeam, TeamReadiness, TeamStatus } from './types'

/** ready / used (every core fielded this war) / not ready (readiness gap). */
export function statusOf(
  team: MetaTeam,
  readiness: TeamReadiness | undefined,
  usedByUnit: Map<string, number>
): TeamStatus {
  const cores = team.heroes.filter((hero) => hero.role === 'core')
  const allCoresUsed =
    cores.length > 0 &&
    cores.every((hero) => (usedByUnit.get(hero.unitId) ?? 0) > 0)

  if (allCoresUsed) return 'used'
  if (readiness && !readiness.ready) return 'not-ready'
  return 'ready'
}
