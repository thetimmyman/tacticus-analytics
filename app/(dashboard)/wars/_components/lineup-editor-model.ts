import { resolveRosterStars } from '@/app/lib/tacticus/stars'
import type {
  HeroMapping,
  RosterUnit,
  WarLineup
} from '../_hooks/useWarLineups'

export type LineupSortField = 'name' | 'rank' | 'faction'
export type LineupSortDirection = 'asc' | 'desc'

export interface EnrichedRosterUnit extends RosterUnit {
  heroMapping: HeroMapping | undefined
}

export type LineupType = WarLineup['lineup_type']
export const slotLimits = { defensive: 5, offensive: 10 } as const
export const sideNames = { defensive: 'Defense', offensive: 'Offense' } as const
export type TeamChoices = {
  heroes: EnrichedRosterUnit[]
  machines: HeroMapping[]
  byId: Map<string, EnrichedRosterUnit>
}

export function lineupChoices(
  catalog: HeroMapping[],
  roster: RosterUnit[]
): TeamChoices {
  const mappings = new Map(catalog.map((h) => [h.unit_id, h]))
  const byId = new Map<string, EnrichedRosterUnit>()
  const available: EnrichedRosterUnit[] = []
  const machines: HeroMapping[] = []
  for (const row of mappings.values()) {
    const unit = {
      id: row.unit_id,
      name: row.display_name || row.unit_id,
      heroMapping: row
    }
    byId.set(row.unit_id, unit)
    if (row.engineId && !byId.has(row.engineId)) byId.set(row.engineId, unit)
    if (row.category === 'Hero') available.push(unit)
    if (row.category === 'MOW') machines.push(row)
  }
  const mine = new Map<string, EnrichedRosterUnit>()
  for (const unit of roster) {
    const heroMapping =
      byId.get(unit.id)?.heroMapping ??
      (unit.engineId ? byId.get(unit.engineId)?.heroMapping : undefined)
    if (heroMapping?.category === 'MOW') continue
    const key = heroMapping?.unit_id || unit.engineId || unit.id
    const enriched = mine.get(key) ?? {
      ...unit,
      heroMapping,
      name: unit.name || heroMapping?.display_name || unit.id
    }
    mine.set(key, enriched)
    for (const id of [key, unit.id, unit.engineId, heroMapping?.engineId])
      if (id) byId.set(id, enriched)
  }
  return { heroes: mine.size ? [...mine.values()] : available, machines, byId }
}
export function lookupChoice(
  source: TeamChoices,
  id: string
): EnrichedRosterUnit {
  return source.byId.get(id) ?? { id, name: id, heroMapping: undefined }
}
export function pickHero(heroes: string[], id: string, source: TeamChoices) {
  const distinct = heroes.filter(
    (h) => lookupChoice(source, h).id !== lookupChoice(source, id).id
  )
  if (distinct.length !== heroes.length) return distinct
  return heroes.length >= 5 ? heroes : [...heroes, id]
}
export function normalizedStats(unit: RosterUnit) {
  return {
    stars:
      typeof unit.starLevel === 'number' ||
      typeof unit.progressionIndex === 'number'
        ? resolveRosterStars(unit.starLevel, unit.progressionIndex)
        : null,
    abilities:
      getAbilityLevels(unit) ??
      (unit.active != null || unit.passive != null
        ? [unit.active ?? '–', unit.passive ?? '–'].join('/')
        : null)
  }
}
export function filterAndSortRoster(
  roster: EnrichedRosterUnit[],
  options: {
    search: string
    faction: string
    alliance: string
    sortField: LineupSortField
    sortDirection: LineupSortDirection
  }
) {
  const search = options.search.trim().toLowerCase()
  return roster
    .filter(
      (unit) =>
        !search ||
        (unit.name ?? '').toLowerCase().includes(search) ||
        unit.heroMapping?.display_name?.toLowerCase().includes(search) ||
        unit.engineId?.toLowerCase().includes(search) ||
        unit.heroMapping?.unit_id.toLowerCase().includes(search) ||
        unit.id.toLowerCase().includes(search)
    )
    .filter(
      (unit) => options.faction === 'all' || unit.faction === options.faction
    )
    .filter(
      (unit) =>
        options.alliance === 'all' || unit.grandAlliance === options.alliance
    )
    .sort((a, b) => {
      let comparison = 0
      switch (options.sortField) {
        case 'name':
          comparison = (a.name ?? '').localeCompare(b.name ?? '')
          break
        case 'rank':
          comparison = (a.rank ?? 0) - (b.rank ?? 0)
          break
        case 'faction':
          comparison = (a.faction ?? '').localeCompare(b.faction ?? '')
          break
      }
      return (
        (options.sortDirection === 'desc' ? -comparison : comparison) ||
        (a.name ?? a.id).localeCompare(b.name ?? b.id)
      )
    })
}

export function filterMachinesOfWar(
  machines: HeroMapping[],
  searchTerm: string
) {
  const search = searchTerm.trim().toLowerCase()
  if (!search) return machines
  return machines.filter(
    (machine) =>
      machine.display_name?.toLowerCase().includes(search) ||
      machine.unit_id.toLowerCase().includes(search)
  )
}

export function getAbilityLevels(unit: RosterUnit | undefined) {
  const abilities = unit?.abilities
  if (!abilities || abilities.length === 0) return null
  const levels = abilities
    .filter((ability) => typeof ability?.level === 'number')
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .map((ability) => ability.level)
  return levels.length > 0 ? levels.join('/') : null
}

export function buildLineupSlots(lineups: WarLineup[], maxLineups: number) {
  const lineupMap = new Map(
    lineups.map((lineup) => [lineup.slot_number, lineup])
  )
  const maxSlot =
    lineups.length > 0
      ? Math.max(...lineups.map((lineup) => lineup.slot_number))
      : 0
  const count = Math.min(Math.max(maxSlot + 1, lineups.length + 1), maxLineups)
  return {
    lineupMap,
    slots: Array.from({ length: count }, (_, index) => index + 1)
  }
}

export function firstAvailableSlot(rows: WarLineup[], side: LineupType) {
  const { lineupMap, slots } = buildLineupSlots(rows, slotLimits[side])
  return slots.find((slot) => !lineupMap.has(slot))
}

export function fieldLabel(side: LineupType, slot: number) {
  return sideNames[side] + ' ' + slot
}
