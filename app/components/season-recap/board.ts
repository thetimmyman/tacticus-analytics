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
