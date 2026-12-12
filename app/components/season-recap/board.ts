/** Display data only. The report has no credentials, routes or identity keys. */
export interface Board {
  guild: string
  mode: 'Guild War' | 'Guild Raid'
  title: string
  period: string
  stats: { label: string; value: string }[]
  columns: string[]
  rows: { name: string; values: string[]; relative: number | null }[]
  benchmark: string
  focus?: {
    title: string
    assetName: string
    level: string
    median: number | null
    best: number | null
    squad: string[]
    usage: number | null
    sides: { name: string; tokens: number }[]
  }
  note: string
}

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2
})

export function amount(n: number) {
  if (!Number.isFinite(n)) return '—'
  return (Math.abs(n) >= 100000 ? compact : integer).format(n).replace('-', '−')
}

export function percent(n: number | null) {
  if (n == null || !Number.isFinite(n)) return '—'
  const rounded = Math.round(n * 10) / 10
  return (rounded > 0 ? '+' : '') + rounded.toFixed(1).replace('-', '−') + '%'
}

export function versus(value: number, baseline: number): number | null {
  return baseline > 0 && Number.isFinite(value)
    ? ((value - baseline) * 100) / baseline
    : null
}

export function duration(minutes: number | null) {
  if (minutes == null) return '—'
  const m = Math.round(minutes)
  return m < 60
    ? m + 'm'
    : Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'
}

// Use the signed comparison at full precision. Missing baselines rank after
// negative values, and ties retain the originating report's order.
type Comparable = { relative: number | null }
export function byRelative(a: Comparable, b: Comparable) {
  if (a.relative === b.relative) return 0
  if (a.relative == null) return 1
  if (b.relative == null) return -1
  return b.relative - a.relative
}
