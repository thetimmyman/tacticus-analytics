import {
  getRankIndexFromName,
  getRarityFromProgressionIndex
} from '@/app/(dashboard)/roster/utils/roster-helpers'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import {
  heroScore,
  scoreTeam,
  type PlayerTokenInfo,
  type SortDirection,
  MIN_PROGRESSION_OPTIONS
} from './guild-teams-shared'
import type { GuildTeamRosterEntry } from './types'

export const defaultFilters = { search: '', role: 'all', rarity: 0, rank: 0 }
export const defaultOrder = { key: 'name', direction: 'asc' as SortDirection }
export type TeamFilters = typeof defaultFilters
export type TeamOrder = typeof defaultOrder

interface Member {
  name: string
  role: string
  roster: Map<string, GuildTeamRosterEntry>
}

export function indexMembers(rows: GuildTeamRosterEntry[]) {
  const members = new Map<string, Member>()
  let lastChanged: string | null = null
  for (const row of rows) {
    if (row.synced_at && (!lastChanged || row.synced_at > lastChanged))
      lastChanged = row.synced_at
    const name = row.player_display_name
    if (!name) continue
    const member = members.get(name) ?? {
      name,
      role: '',
      roster: new Map<string, GuildTeamRosterEntry>()
    }
    if (!member.role && row.guild_role)
      member.role = row.guild_role.toLowerCase()
    if (row.unit_id) member.roster.set(row.unit_id, row)
    members.set(name, member)
  }
  return { members: [...members.values()], lastChanged }
}

function qualifies(
  member: Member,
  filters: TeamFilters,
  heroes: RaidTeamHero[]
) {
  if (filters.role !== 'all' && member.role !== filters.role) return false
  if (!member.name.toLowerCase().includes(filters.search.trim().toLowerCase()))
    return false
  if (!filters.rarity && !filters.rank) return true
  // As in the original tracker, a single character must satisfy both
  // thresholds. Selecting who contributes to score is independent of this filter.
  return heroes.some((hero) => {
    const entry = member.roster.get(hero.unitId)
    if (entry?.stars == null) return false
    const progression =
      entry.progression_index ??
      MIN_PROGRESSION_OPTIONS.find(
        (option) =>
          getRarityFromProgressionIndex(option.value).toLowerCase() ===
          entry.rarity?.toLowerCase()
      )?.value ??
      entry.stars
    const rank = entry.rank_name ? getRankIndexFromName(entry.rank_name) : 0
    return progression >= filters.rarity && rank >= filters.rank
  })
}

export function teamRows(
  members: Member[],
  heroes: RaidTeamHero[],
  selected: Set<string> | null,
  filters: TeamFilters,
  order: TeamOrder,
  tokens?: Map<string, PlayerTokenInfo>
) {
  const scoring = heroes.filter((h) => !selected || selected.has(h.unitId))
  const core = heroes.filter((h) => h.tier === 'core')
  const direction = order.direction === 'asc' ? 1 : -1
  return members
    .filter((member) => qualifies(member, filters, heroes))
    .map((member) => {
      const { name, roster } = member
      const score = scoreTeam(roster, scoring)
      const hasScore = scoring.some((h) => roster.get(h.unitId)?.stars != null)
      const value =
        order.key === 'team_score'
          ? hasScore
            ? score
            : null
          : heroScore(roster.get(order.key))
      return {
        ...member,
        score,
        hasScore,
        sortValue: order.key !== 'team_score' && value === -1 ? null : value,
        coreCount: core.filter((h) => roster.get(h.unitId)?.stars != null)
          .length,
        coreTotal: core.length,
        tokens:
          tokens?.get(name) ?? tokens?.get('norm:' + name.trim().toLowerCase())
      }
    })
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name)
      if (order.key === 'name') return byName * direction
      if (a.sortValue == null || b.sortValue == null)
        return (
          Number(a.sortValue == null) - Number(b.sortValue == null) || byName
        )
      return (a.sortValue - b.sortValue) * direction || byName
    })
}

export type TeamRow = ReturnType<typeof teamRows>[number]
