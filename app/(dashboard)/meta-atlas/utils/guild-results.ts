import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  parseHeroDetails,
  parseMachineOfWarDetails
} from '@/app/lib/utils/battle-log-helpers'
import { resolveHeroMapping, type HeroMapping } from './hero-mapping'

function measured(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

interface TeamCompositionDetails {
  heroDetails: string | null
  machineOfWarDetails: string | null
}

export interface MetaAnalysisEntry {
  bossName: string
  encounterIndex: number
  teamComposition: TeamCompositionDetails | null
  avgDamage: number | null
  maxDamage: number | null
  battleCount: number | null
  winRate: number | null
  // Standard deviation as a percentage of average damage.
  consistency: number | null
  categories: string[]
}

// RETURNS TABLE columns arrive lowercase; teamcomposition's inner jsonb keys stay camelCase.
interface RawMetaAnalysisEntry {
  bossname?: string
  encounterindex?: number
  teamcomposition?: {
    heroDetails?: string | null
    machineOfWarDetails?: string | null
  } | null
  avgdamage?: number
  maxdamage?: number
  battlecount?: number
  winrate?: number
  consistency?: number
  categories?: string[]
}

export function normalizeMetaAnalysisRows(
  metaData: unknown
): MetaAnalysisEntry[] {
  return ((metaData ?? []) as unknown as RawMetaAnalysisEntry[]).map(
    (entry) => {
      const teamComp = entry.teamcomposition
      return {
        bossName: entry.bossname || 'Unknown Boss',
        encounterIndex: entry.encounterindex ?? 0,
        teamComposition: teamComp
          ? {
              heroDetails: teamComp.heroDetails ?? null,
              machineOfWarDetails: teamComp.machineOfWarDetails ?? null
            }
          : null,
        avgDamage: measured(entry.avgdamage),
        maxDamage: measured(entry.maxdamage),
        battleCount: measured(entry.battlecount),
        winRate: measured(entry.winrate),
        consistency: measured(entry.consistency),
        categories: entry.categories ?? []
      }
    }
  )
}

export const guildMeasures = {
  avgDamage: 'Average',
  maxDamage: 'Highest hit',
  battleCount: 'Battles',
  consistency: 'Variation'
} as const

export type GuildMeasure = keyof typeof guildMeasures

export type GuildLineup = MetaAnalysisEntry & {
  id: number
  heroes: string[]
  machine: string | null
  composition: string
  rank: number | null
  search: string
}

export type GuildEncounter = {
  id: string
  encounterIndex: number
  bossName: string
  title: string
  label: string
  rows: GuildLineup[]
  total: number
  peak: number
}

function ranked(rows: GuildLineup[], measure: GuildMeasure) {
  rows.sort((a, b) => {
    const left = a[measure],
      right = b[measure]
    if (left == null || right == null)
      return Number(left == null) - Number(right == null)
    return (
      (measure === 'consistency' ? left - right : right - left) ||
      (b.avgDamage ?? 0) - (a.avgDamage ?? 0) ||
      a.composition.localeCompare(b.composition, 'en-US') ||
      a.id - b.id
    )
  })
  let rank = 0
  rows.forEach((row, i) => {
    if (row[measure] == null) return
    if (rows[i - 1]?.[measure] !== row[measure]) rank = i + 1
    row.rank = rank
  })
}

export function guildEncounters(
  entries: MetaAnalysisEntry[],
  mappings: Map<string, HeroMapping>,
  measure: GuildMeasure
) {
  const groups = new Map<string, GuildEncounter>()
  const name = (id: string) =>
    resolveHeroMapping(id, mappings)?.display_name || id
  entries.forEach((entry, id) => {
    const { bossName, encounterIndex, teamComposition } = entry
    const key = JSON.stringify([bossName, encounterIndex])
    const label = encounterIndex ? 'Prime ' + encounterIndex : 'Main boss'
    const title = getBossDisplayName(bossName)
    const group: GuildEncounter = groups.get(key) ?? {
      id: key,
      bossName,
      encounterIndex,
      title,
      label,
      rows: [],
      total: 0,
      peak: 0
    }
    const unitIds = parseHeroDetails(teamComposition?.heroDetails).filter(
      (unit) => typeof unit === 'string'
    )
    const machineId = parseMachineOfWarDetails(
      teamComposition?.machineOfWarDetails
    )
    const heroes = [...new Set(unitIds.map(name))]
    const machine = typeof machineId === 'string' ? name(machineId) : null
    const composition = heroes.join(', ') + (machine ? ' + ' + machine : '')
    const search = [
      title,
      label,
      bossName,
      ...entry.categories,
      ...unitIds,
      machineId,
      composition
    ]
      .join(' ')
      .toLowerCase()
    group.rows.push({
      ...entry,
      id,
      rank: null,
      composition,
      heroes,
      machine,
      search
    })
    group.total++
    group.peak = Math.max(group.peak, entry[measure] ?? 0)
    groups.set(key, group)
  })
  const all = [...groups.values()]
  for (const group of all) ranked(group.rows, measure)
  return all.sort(
    (a, b) =>
      a.title.localeCompare(b.title, 'en-US') ||
      a.encounterIndex - b.encounterIndex
  )
}

export function matchGuildEncounters(
  groups: GuildEncounter[],
  fight: string,
  query: string
) {
  const value = query.trim().toLowerCase()
  return groups
    .filter((g) => fight === 'all' || g.id === fight)
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => row.search.includes(value))
    }))
    .filter((group) => group.rows.length)
}

export function compareGuildUnits(a: GuildLineup, b: GuildLineup) {
  if (!a.heroes.length || !b.heroes.length) return null
  const shared = a.heroes.filter((unit) => b.heroes.includes(unit))
  const onlyA = a.heroes.filter((unit) => !b.heroes.includes(unit))
  const onlyB = b.heroes.filter((unit) => !a.heroes.includes(unit))
  if (a.machine && a.machine === b.machine) shared.push(a.machine)
  else {
    if (a.machine) onlyA.push(a.machine)
    if (b.machine) onlyB.push(b.machine)
  }
  return { shared, onlyA, onlyB }
}
