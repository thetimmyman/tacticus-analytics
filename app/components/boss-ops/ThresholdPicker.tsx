'use client'

// Same snaps as clampThreshold(), so the picker never offers a value the writer rewrites.
import { THRESHOLD_SNAPS } from '@/app/lib/boss-ops/persistence'

export function ThresholdPicker({
  value,
  disabled,
  busy = false,
  onChange
}: {
  value: number
  disabled: boolean
  busy?: boolean
  onChange: (value: number) => void
}) {
  return (
    <div
      role="group"
      aria-label="HP remaining"
      className="grid grid-cols-5 gap-1"
    >
      {THRESHOLD_SNAPS.map((choice) => (
        <button
          key={choice}
          type="button"
          disabled={disabled}
          aria-disabled={busy || disabled}
          onClick={() => {
            if (!busy && choice !== value) onChange(choice)
          }}
          aria-pressed={value === choice}
          className="no-transition min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) text-xs font-semibold tabular-nums hover:bg-(--hover-bg) aria-pressed:bg-accent-wh40k aria-pressed:text-on-accent-wh40k sm:text-sm"
        >
          {choice}%
        </button>
      ))}
    </div>
  )
}
