import type { GuildTrendsRow } from '@/app/lib/calculations/experimental/guild-trends'
import {
  generateTrendlineData,
  seasonNumberX
} from '@/app/lib/utils/trend-analysis'

export const measures = {
  total_damage: 'Boss damage',
  total_battles: 'Tokens used',
  avg_damage_per_token: 'Damage / token',
  participation_rate: 'Participation',
  reliability_score: 'Reliability',
  vs_cluster_percent: 'Vs cluster'
}

export type Measure = keyof typeof measures
export const measureKeys = Object.keys(measures) as Measure[]
export type Period = { season: string; data: GuildTrendsRow | null }
type Reading = number | null | undefined

export function seasonWindow(
  data: GuildTrendsRow[],
  latestSeason: string
): Period[] {
  const latest = seasonNumberX({ season: latestSeason })
  if (latest == null || !data.length) return []
  const rows = new Map(data.map((row) => [seasonNumberX(row), row]))
  const periods: Period[] = []
  for (let i = Math.max(1, latest - 9); i <= latest; i++) {
    const row = rows.get(i)
    if (row || periods.length)
      periods.push({ season: String(i), data: row ?? null })
  }
  return periods
}
export function percentMeasure(key: Measure) {
  return key === 'vs_cluster_percent' || key === 'participation_rate'
}
export const signedNumber = (value: number) =>
  (value > 0 ? '+' : '') + value.toFixed(1)

const compactFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1
})
export function measureValue(key: Measure, n: Reading, compact = false) {
  if (n == null || !Number.isFinite(n)) return '—'
  if (percentMeasure(key))
    return (key === 'vs_cluster_percent' ? signedNumber(n) : n.toFixed(1)) + '%'
  if (key === 'reliability_score') return n.toFixed(1)
  return compact
    ? compactFormat.format(n)
    : n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

export function measureChange(
  key: Measure,
  value: Reading,
  reference: Reading
) {
  if (
    value == null ||
    reference == null ||
    !Number.isFinite(value) ||
    !Number.isFinite(reference)
  )
    return '—'
  if (percentMeasure(key)) return signedNumber(value - reference) + ' pp'
  if (key === 'reliability_score') return signedNumber(value - reference)
  if (reference === 0) return '—'
  return signedNumber((100 * (value - reference)) / reference) + '%'
}

type Position = { x: number; y: number }
export function trendGeometry(periods: Period[], key: Measure) {
  const trend = generateTrendlineData(
    periods,
    (p) => p.data?.[key],
    seasonNumberX
  )
  const values = periods.flatMap((p) => {
    const n = p.data?.[key]
    return n != null && Number.isFinite(n) ? [n] : []
  })
  const bounded = key === 'participation_rate' || key === 'reliability_score'
  const signed = key === 'vs_cluster_percent'
  const extent = values.length ? [...values, ...(signed ? [0] : [])] : [0, 1]
  const min = Math.min(...extent),
    max = Math.max(...extent)
  const spread = Math.max(max - min, bounded || signed ? 4 : max * 0.12, 1)
  const step = Math.pow(10, Math.floor(Math.log10(spread))) / 2
  const low = Math.max(
    signed ? -Infinity : 0,
    Math.floor((min - 0.12 * spread) / step) * step
  )
  const high = Math.min(
    bounded ? 100 : Infinity,
    Math.ceil((max + 0.12 * spread) / step) * step
  )
  const position = (v: number) => (100 * (high - v)) / (high - low || 1)
  const points = periods.map((p, index) => {
    const value = p.data?.[key]
    return {
      x: periods.length === 1 ? 50 : (index * 100) / (periods.length - 1),
      y: value == null || !Number.isFinite(value) ? null : position(value),
      season: p.season
    }
  })
  const lines: Position[][] = []
  let line: Position[] = []
  for (const { x, y } of points) {
    if (y == null) {
      line = []
      continue
    }
    if (!line.length) lines.push(line)
    line.push({ x, y })
  }
  const ticks = [high, (high + low) / 2, low].map((v) => ({
    y: position(v),
    label: measureValue(key, v, true)
  }))
  const fit = trend
    ? { start: position(trend.startY), end: position(trend.endY) }
    : null
  return { points, lines, trend, ticks, fit, zero: signed ? position(0) : null }
}
