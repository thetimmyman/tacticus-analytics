import { RAID_TEAMS } from '@/app/lib/constants/guild-raid-teams'
import { weightedHeroScore } from '@/app/(dashboard)/guild-teams/guild-teams-shared'
import type { GuildTeamRosterEntry } from '@/app/(dashboard)/guild-teams/types'

export const teamUnitIds = Array.from(
  new Set(RAID_TEAMS.flatMap((team) => team.heroes.map((h) => h.unitId)))
)

export function playerTeams(rows: GuildTeamRosterEntry[], player: string) {
  const roster = new Map<string, GuildTeamRosterEntry>()
  for (const row of rows) {
    if (row.player_display_name === player && row.unit_id && row.stars != null)
      roster.set(row.unit_id, row)
  }
  const ranked = RAID_TEAMS.map((team) => {
    const heroes = team.heroes.map((hero) => ({
      ...hero,
      entry: roster.get(hero.unitId)
    }))
    const core = heroes.filter((h) => h.tier === 'core')
    const reported = heroes.filter((h) => h.entry)
    // The personal report sums positive contributions. In particular the
    // shared -1 sentinel for an absent hero must not lower the player's score.
    const score = reported.reduce(
      (sum, h) => sum + Math.max(0, weightedHeroScore(h.entry, h.tier)),
      0
    )
    return {
      name: team.name,
      id: team.id,
      heroes,
      core,
      coreCount: core.filter((h) => h.entry).length,
      count: reported.length,
      score
    }
  }).sort(
    (a, b) => b.score - a.score || Number(b.count > 0) - Number(a.count > 0)
  )
  return ranked.some((team) => team.count) ? ranked : []
}

export type PlayerTeam = ReturnType<typeof playerTeams>[number]
