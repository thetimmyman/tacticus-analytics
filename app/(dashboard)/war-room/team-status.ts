import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type {
  MetaTeam,
  TeamReadiness,
  TeamStatus,
  WarSide,
  HeroUsage
} from './types'

export const teamStates: Record<
  TeamStatus,
  {
    label: string
    variant: 'success' | 'warning' | 'secondary' | 'destructive'
    order: number
  }
> = {
  ready: { label: 'Ready', variant: 'success', order: 0 },
  partial: { label: 'Partly used', variant: 'warning', order: 1 },
  'not-ready': { label: 'Not ready', variant: 'destructive', order: 2 },
  used: { label: 'Used', variant: 'secondary', order: 3 },
  unknown: { label: 'Unchecked', variant: 'secondary', order: 4 }
}

export function teamsForSide(teams: MetaTeam[], side: WarSide) {
  return teams.filter((team) => team.side === side)
}

export function matchesTeam(
  team: Pick<MetaTeam, 'name' | 'notes' | 'heroes'> & {
    use_against?: string | null
  },
  query: string,
  catalog?: HeroCatalog
) {
  const search = query.trim().toLowerCase()
  return (
    !search ||
    [
      team.name,
      team.notes,
      team.use_against,
      ...team.heroes.flatMap((h) => [
        h.unitId,
        resolveHeroPortrait(h.unitId, catalog).displayName
      ])
    ].some((field) => field?.toLowerCase().includes(search))
  )
}

export function usageIndex(rows: HeroUsage[], catalog?: HeroCatalog) {
  const index = new Map<string, number>()
  for (const row of rows) {
    const { hero } = resolveHeroPortrait(row.unit_id, catalog)
    for (const id of new Set([row.unit_id, hero?.unitId, hero?.engineId])) {
      if (id) index.set(id, (index.get(id) ?? 0) + row.times_fielded)
    }
  }
  return index
}

export function statusOf(
  team: MetaTeam,
  readiness: TeamReadiness | undefined,
  usedByUnit: Map<string, number>
): TeamStatus {
  const core = team.heroes.filter((h) => h.role === 'core')
  const used = core.filter((h) => (usedByUnit.get(h.unitId) ?? 0) > 0).length
  if (core.length > 0 && used === core.length) return 'used'
  if (typeof readiness?.ready !== 'boolean') return 'unknown'
  if (!readiness.ready) return 'not-ready'
  return used ? 'partial' : 'ready'
}

export type TeamRow = {
  team: MetaTeam
  status: TeamStatus
  readiness?: TeamReadiness
}
export function sharedRows(
  teams: MetaTeam[],
  readinessById: Map<string, TeamReadiness>,
  usage: Map<string, number>
) {
  return teams
    .map((team) => {
      const readiness = readinessById.get(team.id)
      return { team, readiness, status: statusOf(team, readiness, usage) }
    })
    .sort(
      (a, b) =>
        teamStates[a.status].order - teamStates[b.status].order ||
        (a.team.priority ?? Infinity) - (b.team.priority ?? Infinity) ||
        (a.readiness?.floor_rank_index ?? Infinity) -
          (b.readiness?.floor_rank_index ?? Infinity)
    )
}
