export function ClearRing({
  rate,
  average
}: {
  rate: number
  average: number | null
}) {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
      <circle
        cx="50"
        cy="50"
        r="43"
        fill="none"
        stroke="var(--card-border)"
        strokeWidth="9"
      />
      <circle
        cx="50"
        cy="50"
        r="43"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="9"
        pathLength={100}
        strokeDasharray={String(100 * rate) + ' 100'}
      />
      {average !== null && (
        <path
          d="M84 50H100"
          stroke="currentColor"
          strokeWidth="2.5"
          transform={'rotate(' + average * 360 + ' 50 50)'}
        />
      )}
    </svg>
  )
}
