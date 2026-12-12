export function relativeChange(
  current: number | null,
  previous?: number | null
) {
  if (current == null || !previous || previous <= 0) return null
  return (current / previous - 1) * 100
}

export function precise(value: number | null | undefined) {
  return value == null || !Number.isFinite(value)
    ? '—'
    : Math.round(value).toLocaleString('en-US')
}

export function signed(value: number, unit = '%', digits = 1) {
  const rounded = Number(value.toFixed(digits))
  return (rounded > 0 ? '+' : '') + rounded.toFixed(digits) + unit
}
