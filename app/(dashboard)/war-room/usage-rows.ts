import type { HeroCatalog } from '@/app/lib/catalogs'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import type { HeroUsage } from './types'

export type UsagePlayer = {
  key: string
  name: string
  fielded: number
  losses: number
}
export type UsageRow = {
  unitId: string
  name: string
  portraitUrl: string
  timesFielded: number
  timesDied: number
  usedBy: number
  playerNames: string[]
  players: UsagePlayer[]
  isMow: boolean
}

function unitEntry(name: string, portraitUrl: string) {
  return {
    name,
    portraitUrl,
    timesFielded: 0,
    timesDied: 0,
    people: new Map<string, UsagePlayer>(),
    isMow: false
  }
}

/** Join aliases before counting people. Two people can share a display name. */
export function buildUsageRows(
  usage: HeroUsage[],
  catalog?: HeroCatalog
): UsageRow[] {
  const groups = new Map<string, ReturnType<typeof unitEntry>>()
  for (const record of usage) {
    const raw = record.unit_id?.trim()
    if (!raw) continue
    const { hero, displayName, portraitUrl } = resolveHeroPortrait(raw, catalog)
    const id = hero?.unitId ?? raw
    const item = groups.get(id) ?? unitEntry(displayName, portraitUrl)
    const fielded = record.times_fielded ?? 0
    const losses = record.times_died ?? 0
    item.timesFielded += fielded
    item.timesDied += losses
    item.isMow ||= record.is_mow === true || hero?.category === 'mow'
    const name = record.player_name?.trim()
    const key = record.player_id
      ? 'id:' + record.player_id
      : name
        ? 'name:' + name
        : null
    if (key) {
      const person = item.people.get(key) ?? {
        key,
        name: '',
        fielded: 0,
        losses: 0
      }
      if (name) person.name = name
      person.fielded += fielded
      person.losses += losses
      item.people.set(key, person)
    }
    groups.set(id, item)
  }
  return [...groups]
    .map(([unitId, { people, ...row }]) => {
      const players = [...people.values()].sort(
        (a, b) => b.fielded - a.fielded || a.name.localeCompare(b.name, 'en-US')
      )
      return {
        ...row,
        unitId,
        usedBy: players.length,
        players,
        playerNames: [
          ...new Set(players.map((p) => p.name).filter(Boolean))
        ].sort()
      }
    })
    .sort(
      (a, b) =>
        b.timesFielded - a.timesFielded || a.name.localeCompare(b.name, 'en-US')
    )
}

export function visibleUsage(
  rows: UsageRow[],
  type: 'all' | 'heroes' | 'machines',
  text: string
) {
  const q = text.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (type === 'all' || r.isMow === (type === 'machines')) &&
      (!q ||
        r.name.toLowerCase().includes(q) ||
        r.unitId.toLowerCase().includes(q))
  )
}
