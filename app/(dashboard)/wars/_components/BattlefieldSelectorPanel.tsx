'use client'
import { SegmentedToggle } from '@tacticus/ui-kit'
import type { Level } from './zone-plan'

const levels = [
  { value: '1', label: 'BF1', name: 'Recruit', factor: 0.5 },
  { value: '2', label: 'BF2', name: 'Veteran', factor: 0.75 },
  { value: '3', label: 'BF3', name: 'Elite', factor: 1 },
  { value: '4', label: 'BF4', name: 'Champion', factor: 1.25 },
  { value: '5', label: 'BF5', name: 'Hero', factor: 1.5 }
]

export default function BattlefieldSelectorPanel({
  level,
  pick,
  recommended,
  preferred,
  current
}: {
  level: Level
  pick: (level: Level) => void
  recommended: { level: Level; average: number } | null
  preferred?: Level
  current?: number | null
}) {
  const choice = levels[level - 1]!
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
      <SegmentedToggle
        label="Battlefield level"
        value={String(level)}
        options={levels}
        onChange={(v) => pick(Number(v) as Level)}
        className="grid w-full grid-cols-5 sm:w-auto [&_button]:min-h-11 [&_button]:px-1 [&_button]:text-sm sm:[&_button]:px-3"
      />
      <div className="min-w-0 flex-1 basis-56 text-xs text-secondary-wh40k">
        <p
          role="status"
          className="font-semibold text-primary-wh40k sm:text-sm"
        >
          {choice.name} · {choice.factor}× multiplier{' '}
          {preferred && ' · Preferred BF' + preferred}
          {current != null && current > 0 && ' · Live BF' + current}
        </p>
        {recommended ? (
          <p>
            Avg level {recommended.average} · Suggested BF{recommended.level}
          </p>
        ) : (
          <p>Player levels unavailable for a suggestion.</p>
        )}
      </div>
    </div>
  )
}
