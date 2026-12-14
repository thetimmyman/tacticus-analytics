'use client'

/** Kill / threshold / skip selector for a prime encounter. */
import { Ban, Crosshair, Gauge } from 'lucide-react'
import type { SideBehaviour } from '@/app/lib/boss-ops/encounter-ops-types'

export function BehaviourToggle({
  value,
  disabled,
  busy = false,
  onChange
}: {
  value: SideBehaviour
  disabled: boolean
  busy?: boolean
  onChange: (value: SideBehaviour) => void
}) {
  const options: Array<{
    value: SideBehaviour
    label: string
    Icon: typeof Crosshair
  }> = [
    { value: 'kill', label: 'Kill', Icon: Crosshair },
    { value: 'threshold', label: 'Threshold', Icon: Gauge },
    { value: 'skip', label: 'Skip', Icon: Ban }
  ]
  return (
    <div
      role="group"
      aria-label="Prime rule"
      className="@container/rule grid grid-cols-[1fr_1.25fr_1fr] gap-0.5 rounded-xl border border-(--card-border) bg-(--surface-well) p-1"
    >
      {options.map(({ value: optionValue, label, Icon }) => {
        const active = value === optionValue
        return (
          <button
            key={optionValue}
            type="button"
            disabled={disabled}
            aria-disabled={busy || disabled}
            aria-pressed={active}
            onClick={() => {
              if (!busy && !active) onChange(optionValue)
            }}
            className="no-transition inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-transparent text-xs font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k disabled:cursor-not-allowed aria-pressed:border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] @[22rem]/rule:text-sm"
          >
            <Icon aria-hidden className="hidden size-4 @[22rem]/rule:inline" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
