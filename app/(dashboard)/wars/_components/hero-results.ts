import { z } from 'zod'
import { teamUnit, reportLimit, type Side } from './combinations'
import type { UnitPerformance } from '../_types'

export type HeroSort = {
  key: 'unit' | 'uses' | 'winRate' | 'avgKills' | 'avgScore'
  direction: 'asc' | 'desc'
}
export const periods = [1, 2, 4, 8] as const
export type HeroPeriod = (typeof periods)[number]

const decimal = z
  .union([z.number(), z.string().regex(/^-?\d+(?:\.\d+)?$/)])
  .transform(Number)
  .pipe(z.number().finite())
const count = decimal.pipe(z.number().nonnegative().int())
const response = z.object({
  heroes: z.array(
    z.object({
      hero_key: z.string().min(1),
      uses: count,
      wins: count,
      losses: count,
      win_rate: decimal.pipe(z.number().min(0).max(100)),
      avg_score: decimal.nullish(),
      avg_kills: decimal.nullish()
    })
  )
})

export function readHeroResults(data: unknown): UnitPerformance[] {
  return response.parse(data).heroes.map((row) => ({
    unit: teamUnit(row.hero_key),
    sourceKey: row.hero_key,
    uses: row.uses,
    wins: row.wins,
    losses: row.losses,
    winRate: row.win_rate,
    avgScore: row.avg_score ?? null,
    avgKills: row.avg_kills ?? null
  }))
}

const decimalFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})
export function average(value: number | null) {
  return value == null ? '—' : decimalFormat.format(value)
}
export function heroUrl(side: Side, period: HeroPeriod) {
  return (
    '/api/wars/analytics/performance?' +
    new URLSearchParams({
      side,
      limit: String(reportLimit),
      season_count: String(period)
    })
  )
}
export function heroKey(row: UnitPerformance) {
  return row.sourceKey ?? row.unit.id
}
export function sortHeroes(
  rows: UnitPerformance[],
  { key, direction }: HeroSort
) {
  const sign = direction === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const byName =
      a.unit.name.localeCompare(b.unit.name, 'en') ||
      heroKey(a).localeCompare(heroKey(b), 'en')
    if (key === 'unit') return sign * byName
    const left = a[key],
      right = b[key]
    if (left === right) return byName
    if (left === null) return 1
    if (right === null) return -1
    return (left - right) * sign
  })
}
