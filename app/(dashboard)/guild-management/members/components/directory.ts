import type {
  ExtendedMember as Member,
  TokenUsageData,
  RoleFilter,
  SortColumn,
  BossPerformanceData
} from './types'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { getTokenUsageSummary } from './utils'

export type ProfileScope = 'all' | 'unclaimed' | 'unassigned'
export type MemberSort = { column: SortColumn; direction: 'asc' | 'desc' }
type Criteria = {
  search: string
  role: RoleFilter
  scope: ProfileScope
  sort: MemberSort
}
const order = ['leader', 'officer', 'member']
const collator = new Intl.Collator('en-US', {
  sensitivity: 'base',
  numeric: true
})

export function profileScope(m: Member, scope: ProfileScope) {
  if (scope === 'unclaimed') return !m.user_id
  if (scope === 'unassigned') return !m.primary_boss && !m.secondary_boss
  return true
}
export function assignmentLabel(member: Member) {
  const boss = member.primary_boss || member.secondary_boss
  return boss ? getBossDisplayName(boss) : 'Unassigned'
}
export function strongest(rows: BossPerformanceData[] = []) {
  return rows.reduce<BossPerformanceData | undefined>(
    (best, r) =>
      Number.isFinite(r.player_vs_guild_avg) &&
      (!best || r.player_vs_guild_avg > best.player_vs_guild_avg)
        ? r
        : best,
    undefined
  )
}

export function directoryRows(
  members: Member[],
  filters: Criteria,
  balances: Record<string, TokenUsageData>,
  bosses: Record<string, BossPerformanceData[]>
) {
  const term = filters.search.trim().toLowerCase()
  const { column, direction } = filters.sort
  const value = (member: Member) => {
    switch (column) {
      case 'player':
        return member.display_name
      case 'role': {
        const rank = order.indexOf(member.role?.toLowerCase() ?? '')
        return rank < 0 ? order.length : rank
      }
      case 'assignment':
        return assignmentLabel(member)
      case 'status':
        return member.user_id ? 1 : 0
      case 'notes':
        return member.officer_notes || null
      case 'token':
        return getTokenUsageSummary(member, balances)?.available ?? null
      case 'performance':
        return (
          strongest(bosses[member.display_name ?? ''])?.player_vs_guild_avg ??
          null
        )
    }
  }
  return members
    .filter(
      (m) =>
        profileScope(m, filters.scope) &&
        (filters.role === 'all' || m.role === filters.role) &&
        (!term ||
          [
            m.display_name,
            m.discord_username,
            m.user_id,
            m.guild_code,
            m.role
          ].some((v) => v?.toLowerCase().includes(term)))
    )
    .map((member) => ({ member, key: value(member) }))
    .sort((a, b) => {
      if (a.key == null && b.key != null) return 1
      if (b.key == null && a.key != null) return -1
      const diff =
        typeof a.key === 'number' && typeof b.key === 'number'
          ? a.key - b.key
          : collator.compare(String(a.key ?? ''), String(b.key ?? ''))
      return (
        (direction === 'asc' ? diff : -diff) ||
        collator.compare(
          a.member.display_name ?? '',
          b.member.display_name ?? ''
        )
      )
    })
    .map((item) => item.member)
}
