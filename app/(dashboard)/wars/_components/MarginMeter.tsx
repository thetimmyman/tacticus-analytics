// A midpoint shared by every row keeps wins and losses on the same scale.
export function MarginMeter({
  margin,
  maximum,
  compact = false
}: {
  margin: number | null
  maximum: number
  compact?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={
        'relative overflow-hidden rounded-full bg-(--card-border) ' +
        (compact ? 'block h-1 w-full' : 'hidden h-1.5 w-24 xl:inline-block')
      }
    >
      {margin !== null && (
        <span
          className={
            'absolute inset-y-0 ' +
            (margin < 0 ? 'bg-(--danger)' : 'bg-(--success)')
          }
          style={{
            width: (Math.abs(margin) / maximum) * 50 + '%',
            ...(margin < 0 ? { right: '50%' } : { left: '50%' })
          }}
        />
      )}
      <span className="absolute inset-y-0 left-1/2 w-px bg-(--text-secondary)" />
    </span>
  )
}
