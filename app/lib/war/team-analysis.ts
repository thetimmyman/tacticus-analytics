import { z } from 'zod'

import { teamSize, unitKeyPattern } from './team-keys'
export { teamSize, unitKeyPattern }
const key = z.string().regex(unitKeyPattern)
const attack = z
  .array(key)
  .length(teamSize)
  .refine((keys) => new Set(keys).size === teamSize)
export function validAttack(value: unknown): value is string[] {
  return attack.safeParse(value).success
}

export function linkedTeam(value: string | null) {
  const ids = value?.split(',')
  return validAttack(ids) ? ids : []
}

export function analysisHref(ids: string[], season: string | null) {
  if (!validAttack(ids)) return
  const params = new URLSearchParams({ team: ids.join(',') })
  if (season) params.set('season', season)
  return '/wars/analyze/team?' + params.toString()
}

export type TeamRequest = { heroKeys: string[]; seasonCount: number }
const count = z.number().int().nonnegative()
const rate = z.number().min(0).max(100)
const group = z.object({ uses: count, winRate: rate })

export const teamReport = z
  .object({
    totalUsed: count,
    wins: count,
    losses: count,
    winRate: rate,
    avgScore: z.number().finite().nullable(),
    zoneBreakdown: z.array(group.extend({ zoneType: z.string().nullable() })),
    debuffBreakdown: z.array(
      group.extend({ debuffLevel: z.string().nullable() })
    ),
    matchups: z.array(group.extend({ defenderTeam: z.string().min(1) }))
  })
  .refine((r) => r.wins + r.losses <= r.totalUsed)

export type TeamAnalysis = z.infer<typeof teamReport>
