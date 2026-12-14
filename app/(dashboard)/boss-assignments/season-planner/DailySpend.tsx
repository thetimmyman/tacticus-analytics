'use client'

import { useMemo, useState } from 'react'
import type { PlannedSession } from '@/app/lib/boss-assignments/season-planner/planner-engine'
import { planDays } from './plan-days'

const dateLabel = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric'
})
const label = (key: string) => dateLabel.format(new Date(key))

export default function DailySpend({
  sessions,
  timeZone
}: {
  sessions: PlannedSession[]
  timeZone: string
}) {
  const days = useMemo(() => planDays(sessions, timeZone), [sessions, timeZone])
  const [index, setIndex] = useState(0)
  const selected = Math.min(index, days.length - 1)
  const day = days[selected]
  if (!day) return null
  const high = Math.max(1, ...days.map((d) => d.tokens))
  const current =
    label(day.key) +
    ' · ' +
    day.tokens +
    (day.tokens === 1 ? ' token' : ' tokens') +
    ' · ' +
    day.sessions +
    (day.sessions === 1 ? ' session' : ' sessions')
  return (
    <div className="min-w-0 space-y-1 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2.5 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-1 text-xs">
        <span className="font-semibold text-secondary-wh40k">Daily spend</span>
        <span className="font-semibold text-primary-wh40k tabular-nums">
          {current}
        </span>
      </div>
      <div className="relative flex h-11 items-end gap-1 rounded-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--primary)">
        {days.map((item, i) => (
          <span
            aria-hidden="true"
            key={item.key}
            className={
              'min-w-0 flex-1 rounded-t-sm ' +
              (i === selected
                ? 'bg-(--accent) outline-1 outline-(--text-primary)'
                : 'bg-[color-mix(in_srgb,var(--accent)_48%,var(--card-bg))]')
            }
            style={{
              height: item.tokens ? (100 * item.tokens) / high + '%' : '2px'
            }}
          />
        ))}
        {days.length > 1 ? (
          <input
            type="range"
            min={1}
            step={1}
            max={days.length}
            aria-label="Daily token spend"
            aria-valuetext={current}
            value={selected + 1}
            className="absolute inset-0 h-full w-full cursor-crosshair opacity-0"
            style={{
              paddingInline: 'max(0px, calc(' + 50 / days.length + '% - 8px))'
            }}
            onChange={(event) => setIndex(Number(event.target.value) - 1)}
            onPointerMove={(event) => {
              if (event.pointerType !== 'mouse' || event.buttons !== 0) return
              const rect = event.currentTarget.getBoundingClientRect()
              if (rect.width)
                setIndex(
                  Math.max(
                    0,
                    Math.min(
                      days.length - 1,
                      Math.floor(
                        ((event.clientX - rect.left) * days.length) / rect.width
                      )
                    )
                  )
                )
            }}
          />
        ) : null}
      </div>
      <div className="flex justify-between text-xs text-secondary-wh40k">
        <span>{label(days[0]!.key)}</span>
        {days.length > 1 ? (
          <>
            <span>Peak · {high}</span>
            <span>{label(days[days.length - 1]!.key)}</span>
          </>
        ) : null}
      </div>
    </div>
  )
}
