import { targetBand } from './performance-display'

// Keep a common domain and a visible baseline, even for a single search result.
export function ScoreTrack({
  value,
  target,
  limit,
  fill = 'bg-accent-wh40k'
}: {
  value: number | null
  target: boolean
  limit: number
  fill?: string
}) {
  const origin = target ? 100 / limit : 50
  const extent =
    value == null
      ? 0
      : Math.min(100, (Math.abs(value) / limit) * (target ? 100 : 50))
  const start = target
    ? 0
    : value != null && value < 0
      ? origin - extent
      : origin
  const band = targetBand(value)
  return (
    <span aria-hidden className="relative flex h-4 min-w-0 flex-1 items-center">
      <span className="absolute inset-x-0 h-2 rounded-full bg-[color-mix(in_srgb,var(--text-secondary)_12%,transparent)]" />
      {value != null && (
        <span
          className={
            'absolute h-2 rounded-full ' + (target ? band.color : fill)
          }
          title={
            target
              ? 'Target-weighted score: ' +
                value.toFixed(2) +
                ' - ' +
                band.label
              : undefined
          }
          style={{
            left: start + '%',
            width: extent + '%',
            minWidth: extent > 0 ? 2 : 0
          }}
        />
      )}
      <span
        style={{ left: origin + '%' }}
        className="absolute h-4 w-px bg-(--text-secondary)"
      />
    </span>
  )
}
