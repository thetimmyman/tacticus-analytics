import { byRelative } from './board'
import type { Database } from '@tacticus/app-core/types'
import { parseHeroDetails } from '@/app/lib/utils/battle-log-helpers'
import { memberName } from './labels'

export type RaidHit = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  | 'userId'
  | 'displayName'
  | 'damageType'
  | 'damageDealt'
  | 'rarity'
  | 'set'
  | 'encounterId'
  | 'Name'
  | 'loopIndex'
  | 'remainingHp'
  | 'maxHp'
  | 'startedOn'
  | 'completedOn'
  | 'heroDetails'
>

export const battle = (hit: RaidHit) => hit.damageType === 'Battle'
export const main = (hit: RaidHit) => hit.encounterId === 0

export function median(hits: RaidHit[]) {
  const values = hits
    .filter(battle)
    .flatMap((hit) => (hit.damageDealt === null ? [] : [hit.damageDealt]))
    .sort((a, b) => a - b)
  if (!values.length) return null
  const mid = Math.floor(values.length / 2)
  return (values[mid]! + values[Math.floor((values.length - 1) / 2)]!) / 2
}

export function squadKey(h: RaidHit, cache?: Map<string, string>) {
  if (!h.heroDetails) return ''
  const cached = cache?.get(h.heroDetails)
  if (cached !== undefined) return cached
  const key = parseHeroDetails(h.heroDetails)
    .filter((id) => /^[a-z0-9_-]+$/i.test(id))
    .slice(0, 5)
    .join(',')
  cache?.set(h.heroDetails, key)
  return key
}

export function topSquad(bosses: RaidHit[], cache?: Map<string, string>) {
  const teams = new Map<string, number>()
  for (const h of bosses) {
    const key = squadKey(h, cache)
    if (!key) continue
    teams.set(key, (teams.get(key) ?? 0) + 1)
  }
  return mostUsed(teams, bosses.length)
}

export function mostUsed(teams: Map<string, number>, tokens: number) {
  const mostPlayed = [...teams].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  )[0]
  return {
    squad: mostPlayed?.[0].split(',') ?? [],
    usage: mostPlayed ? Math.round((mostPlayed[1] * 100) / tokens) : null
  }
}

export function recapMemberKey(hit: RaidHit) {
  return hit.userId || 'anonymous:' + (hit.displayName ?? '')
}

export function memberGroups(battles: RaidHit[]) {
  const members = new Map<string, RaidHit[]>()
  for (const hit of battles) {
    const key = recapMemberKey(hit)
    const group = members.get(key) ?? []
    group.push(hit)
    members.set(key, group)
  }
  return [...members].map(([id, rows]) => ({
    id,
    name: memberName(rows.find((h) => h.displayName)?.displayName ?? null, id),
    tokens: rows.length,
    damage: rows.reduce((sum, h) => sum + (h.damageDealt ?? 0), 0),
    rows
  }))
}

interface MemberResult {
  name: string
  damage: number
  tokens: number
  relative: number | null
}

export function byPerformance(a: MemberResult, b: MemberResult) {
  return (
    byRelative(a, b) ||
    b.damage - a.damage ||
    b.tokens - a.tokens ||
    a.name.localeCompare(b.name)
  )
}
