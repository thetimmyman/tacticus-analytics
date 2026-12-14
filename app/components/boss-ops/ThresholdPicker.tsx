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
      className="grid grid-cols-5 gap-1 rounded-xl border border-(--card-border) bg-(--surface-well) p-1"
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
          className="no-transition min-h-11 min-w-0 rounded-lg border border-transparent text-xs font-medium tabular-nums text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] sm:text-sm"
        >
          {choice}%
        </button>
      ))}
    </div>
  )
}
