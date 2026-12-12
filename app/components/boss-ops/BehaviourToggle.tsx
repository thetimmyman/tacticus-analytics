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
      className="@container/rule grid grid-cols-[1fr_1.25fr_1fr] gap-1 rounded-xl border border-(--card-border) bg-(--card-bg) p-1"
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
            className="no-transition inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg text-xs font-medium text-primary-wh40k hover:bg-(--hover-bg) disabled:cursor-not-allowed aria-pressed:bg-accent-wh40k aria-pressed:text-on-accent-wh40k @[22rem]/rule:text-sm"
          >
            <Icon aria-hidden className="hidden size-4 @[22rem]/rule:inline" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
