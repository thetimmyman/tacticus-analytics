import type { HeroCatalog } from '@/app/lib/catalogs/heroes'
import {
  extractBadge,
  resolveHeroPortrait
} from '@/app/lib/catalogs/hero-portrait-resolver'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import type { Unit } from '../_types'
import {
  appendWarMetaSelection,
  type WarMetaFilters,
  type WarMetaSelection
} from '../_hooks/warMetaFilters'
import { z } from 'zod'

export type Side = 'offense' | 'defense'
export type TeamSize = 2 | 3 | 5
export type Choice = {
  size: TeamSize
  season: number | null
  level: number | null
  min: number
  sort: 'uses' | 'rate'
  search: string
}
export type Flex = {
  unit: Unit
  uses: number
  frequency: number
  winRate: number | null
}
export type Team = {
  id: string
  units: Unit[]
  uses: number
  wins: number
  winRate: number
  flex: Flex[]
}
export const reportLimit = 500
export const sampleSizes = [1, 3, 5, 10, 25, 50] as const
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
export function rate(number: number) {
  return decimal.format(number) + '%'
}
export function terms(side: Side) {
  return side === 'offense'
    ? { rate: 'Win rate', won: 'Wins', lost: 'Losses', side: 'Offense' }
    : { rate: 'Hold rate', won: 'Holds', lost: 'Breaches', side: 'Defense' }
}
export function defaultChoice(size: TeamSize): Choice {
  return {
    size,
    season: null,
    level: null,
    min: size === 5 ? 3 : 5,
    sort: size === 5 ? 'rate' : 'uses',
    search: ''
  }
}

type Reader = { get(key: string): string | null }
export function readChoice(params: Reader, base: 3 | 5): Choice {
  const size = base === 3 && params.get('size') === '2' ? 2 : base
  const level = Number(params.get('level'))
  const season = Number(params.get('warSeason'))
  const sort = params.get('sort')
  const fallback = defaultChoice(size)
  return {
    size,
    season:
      Number.isSafeInteger(season) && season > 0 && season <= 9999
        ? season
        : null,
    level: Number.isInteger(level) && level > 0 && level <= 5 ? level : null,
    sort: sort === 'rate' || sort === 'uses' ? sort : fallback.sort,
    min:
      sampleSizes.find((n) => n === Number(params.get('minUses'))) ??
      fallback.min,
    search: (params.get('heroes') ?? '').slice(0, 120)
  }
}
export function teamHref(
  path: string,
  raidSeason: string | null,
  choice?: Choice
) {
  const params = new URLSearchParams()
  if (choice) {
    const fallback = defaultChoice(choice.size)
    if (choice.size === 2) params.set('size', '2')
    if (choice.season) params.set('warSeason', String(choice.season))
    if (choice.level) params.set('level', String(choice.level))
    if (choice.min !== fallback.min) params.set('minUses', String(choice.min))
    if (choice.sort !== fallback.sort) params.set('sort', choice.sort)
    if (choice.search.trim()) params.set('heroes', choice.search.trim())
  }
  return getHrefWithSeason(path + (params.size ? '?' + params : ''), raidSeason)
}

// The global functions rank by use before applying their cap. A single
// request at the lowest minimum lets users narrow the sample locally.
export function combinationUrl(
  side: Side,
  choice: Pick<Choice, 'size' | 'season' | 'level'>
) {
  const params = new URLSearchParams({
    side,
    limit: String(reportLimit),
    min_uses: '1'
  })
  const selection: WarMetaSelection = {
    season: choice.season,
    battlefieldLevel: choice.level
  }
  appendWarMetaSelection(params, selection)
  if (choice.size !== 5) params.set('core_size', String(choice.size))
  return (
    '/api/wars/analytics/' +
    (choice.size === 5 ? 'lineups' : 'cores') +
    '?' +
    params
  )
}
export function teamUnit(
  key: string,
  catalog?: HeroCatalog | null,
  fallback?: string
): Unit {
  const { hero, displayName, portraitUrl } = resolveHeroPortrait(key, catalog)
  const name = hero ? displayName : fallback || displayName || 'Unknown hero'
  return {
    id: hero?.unitId || key,
    name,
    shortCode: extractBadge(name),
    portraitUrl: portraitUrl || undefined
  }
}

const key = z.string().min(1)
const value = z
  .union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/)])
  .transform(Number)
const count = value.pipe(z.number().int().min(0))
const percentage = value.pipe(z.number().min(0).max(100))
const hero = z.object({
  heroKey: key.optional(),
  unitId: key.optional(),
  id: key.optional(),
  name: key.optional()
})
const record = { wins: count, win_rate: percentage }
const lineups = z.array(
  z.object({
    ...record,
    lineup_id: key,
    units_json: z.array(hero).length(5),
    uses: count
  })
)
const cores = z.array(
  z.object({
    ...record,
    core_id: key,
    core_heroes: z.array(key),
    total_uses: count,
    flex_options: z
      .array(
        z.object({
          heroKey: key,
          uses: count,
          frequency: value,
          winRate: percentage.nullable()
        })
      )
      .nullish()
  })
)
const filters = z.object({
  seasons: z.array(z.number().int()),
  battlefieldLevels: z.array(z.number().int())
})
export type Report = { teams: Team[]; filters: WarMetaFilters }
export function readReport(data: unknown, size: TeamSize): Report {
  const input = z
    .object({
      filters: filters.nullish(),
      cores: z.unknown().optional(),
      lineups: z.unknown().optional()
    })
    .parse(data)
  const teams: Team[] =
    size === 5
      ? lineups.parse(input.lineups).map((row) => ({
          id: row.lineup_id,
          uses: row.uses,
          wins: row.wins,
          winRate: row.win_rate,
          flex: [],
          units: row.units_json.map((u) =>
            teamUnit(
              u.heroKey || u.unitId || u.id || u.name || '',
              null,
              u.name
            )
          )
        }))
      : cores.parse(input.cores).map((row) => ({
          id: row.core_id,
          uses: row.total_uses,
          wins: row.wins,
          winRate: row.win_rate,
          units: row.core_heroes.map((id) => teamUnit(id)),
          flex: (row.flex_options ?? []).map((item) => ({
            unit: teamUnit(item.heroKey),
            frequency: item.frequency,
            winRate: item.winRate,
            uses: item.uses
          }))
        }))
  if (
    teams.some(
      (row) =>
        row.units.length !== size ||
        !row.uses ||
        row.wins > row.uses ||
        row.units.some((u) => !u.id)
    )
  )
    throw new Error('Incomplete war combinations')
  return {
    teams,
    filters: input.filters ?? { seasons: [], battlefieldLevels: [] }
  }
}

export function resolveReport(teams: Team[], catalog: HeroCatalog): Team[] {
  const unit = (u: Unit) => teamUnit(u.id, catalog, u.name)
  return teams.map((team) => ({
    ...team,
    units: team.units.map(unit),
    flex: team.flex.map((row) => ({ ...row, unit: unit(row.unit) }))
  }))
}
function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
}
export function selectTeams(teams: Team[], choice: Choice) {
  const query = normalize(choice.search)
    .split(/[\s,]+/)
    .filter(Boolean)
  return teams
    .filter((team) => {
      if (team.uses < choice.min) return false
      if (!query.length) return true
      const names = normalize(team.units.map((u) => u.name).join(' '))
      return query.every((value) => names.includes(value))
    })
    .sort((a, b) => {
      const uses = b.uses - a.uses
      const success = b.winRate - a.winRate
      return (
        (choice.sort === 'uses' ? uses || success : success || uses) ||
        a.id.localeCompare(b.id)
      )
    })
}
export function splitTeams(left: Team, right: Team) {
  const remaining = [...right.units]
  const shared: Unit[] = []
  const unique: Unit[] = []
  for (const unit of left.units) {
    const index = remaining.findIndex((candidate) => candidate.id === unit.id)
    if (index < 0) unique.push(unit)
    else {
      shared.push(unit)
      remaining.splice(index, 1)
    }
  }
  return { shared, left: unique, right: remaining }
}
