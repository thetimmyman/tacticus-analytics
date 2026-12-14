import type { BoxWhiskerStats } from './boxWhiskerUtils'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function BoxWhiskerPlot({
  stats,
  ceiling
}: {
  stats: BoxWhiskerStats
  ceiling: number
}) {
  const scale = (value: number) => (100 * value) / Math.max(1, ceiling) + '%'
  const readings = [
    ['Min', stats.min],
    ['25th percentile', stats.q1],
    ['Median', stats.median],
    ['75th percentile', stats.q3],
    ['Max', stats.max]
  ] as const
  return (
    <div className="min-w-0">
      <div aria-hidden className="relative mx-1 mb-2 h-6">
        <div className="absolute inset-0 grid grid-cols-4 border-r border-(--card-border)">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className="border-l border-(--card-border)" />
          ))}
        </div>
        <div className="absolute inset-x-0 top-1/2 h-px bg-(--card-border)" />
        <div
          className="absolute inset-y-1 flex items-center border-x-2 border-(--text-secondary)"
          style={{
            left: scale(stats.min),
            width: scale(stats.max - stats.min)
          }}
        >
          <span className="block h-0.5 w-full bg-(--text-secondary)" />
        </div>
        <div
          className="absolute inset-y-0 rounded border-2 border-(--accent) bg-[color-mix(in_srgb,var(--accent)_24%,var(--dropdown-bg-solid))]"
          style={{ left: scale(stats.q1), width: scale(stats.q3 - stats.q1) }}
        />
        <div
          className="absolute -inset-y-0.5 w-1 -translate-x-1/2 rounded bg-(--text-primary) ring-1 ring-(--dropdown-bg-solid)"
          style={{ left: scale(stats.median) }}
        />
      </div>
      <dl className="grid min-w-0 grid-cols-3 gap-x-1.5 gap-y-2 sm:grid-cols-5">
        {readings.map(([label, value], i) => (
          <div
            key={label}
            className={
              'min-w-0 ' +
              (i === 2
                ? 'font-bold text-primary-wh40k'
                : 'font-medium text-secondary-wh40k') +
              (i === 1 || i === 3 ? ' max-sm:row-start-2' : '')
            }
          >
            <dt className="text-xs">{label}</dt>
            <dd className="text-sm wrap-anywhere tabular-nums">
              {number.format(value)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
