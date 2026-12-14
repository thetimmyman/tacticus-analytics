type Ranks = Array<number | null>

/** Higher on the chart means closer to #1. No interpolated seasons. */
export function RankPlot({
  primary,
  comparison,
  small = false
}: {
  primary: Ranks
  comparison?: Ranks
  small?: boolean
}) {
  const width = small ? 76 : 456,
    height = small ? 28 : 120,
    margin = small ? 4 : 12
  const last = Math.max(
    2,
    ...[...primary, ...(comparison ?? [])].map((rank) => rank ?? 1)
  )
  const x = (slot: number) =>
    margin + (slot * (width - margin * 2)) / Math.max(1, primary.length - 1)
  const y = (rank: number) =>
    margin + ((rank - 1) * (height - margin * 2)) / (last - 1)
  const series = (ranks: Ranks, second = false) => (
    <g
      stroke={second ? 'var(--text-secondary)' : 'var(--accent)'}
      fill={second ? 'var(--dropdown-bg-solid)' : 'var(--accent)'}
    >
      {ranks.map((rank, slot) => {
        if (rank == null) return null
        const previous = ranks[slot - 1]
        return (
          <g key={x(slot)}>
            {previous != null && (
              <line
                x1={x(slot - 1)}
                x2={x(slot)}
                y1={y(previous)}
                y2={y(rank)}
                strokeWidth={small ? 1.75 : 3}
                strokeDasharray={second ? '6 5' : undefined}
                strokeLinecap="round"
              />
            )}
            {second ? (
              <rect
                x={x(slot) - 4}
                y={y(rank) - 4}
                width="8"
                height="8"
                strokeWidth="2"
              />
            ) : (
              <circle
                cx={x(slot)}
                cy={y(rank)}
                r={small ? 2 : 4.5}
                stroke={small ? 'none' : 'var(--dropdown-bg-solid)'}
                strokeWidth="1.5"
              />
            )}
          </g>
        )
      })}
    </g>
  )
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      className={small ? 'h-7 w-[76px] max-w-full' : 'w-full'}
    >
      {!small &&
        [1, (last + 1) / 2, last].map((rank) => (
          <line
            key={rank}
            x1={margin}
            x2={width - margin}
            y1={y(rank)}
            y2={y(rank)}
            stroke="var(--card-border)"
            strokeDasharray="3 3"
          />
        ))}
      {series(primary)}
      {comparison && series(comparison, true)}
    </svg>
  )
}
