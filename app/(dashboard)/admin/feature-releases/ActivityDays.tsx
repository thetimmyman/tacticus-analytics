'use client'

import { useState, type CSSProperties } from 'react'
import { Button } from '@tacticus/ui-kit'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  countFormat,
  stampFormat,
  type ActivityInterval
} from '@/app/lib/analytics/profile-activity'

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric'
})
const intervalLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
})
const step = 'size-11 min-h-11 shrink-0 px-0!'
function profileCount(n: number) {
  return countFormat.format(n) + (n === 1 ? ' profile' : ' profiles')
}

export function ActivityDays({ intervals }: { intervals: ActivityInterval[] }) {
  const last = intervals.length - 1
  const [index, setIndex] = useState(last)
  const [hover, setHover] = useState<number | null>(null)
  const selected = intervals[index]
  const current = intervals[hover ?? index]
  const first = intervals[0]
  const final = intervals[last]
  if (!first || !final || !selected || !current) return null
  const peak = Math.max(...intervals.map((bucket) => bucket.count))
  const start = Date.parse(first.from)
  const end = Date.parse(final.until)
  const highlighted = hover ?? index
  return (
    <section className="min-w-0 space-y-2 border-t border-(--card-border) pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="text-base font-semibold">Latest visits</h3>
        <p className="text-xs text-secondary-wh40k">
          Each profile counts once. A return visit moves it to a newer 24-hour
          interval.
        </p>
      </div>
      {!peak ? (
        <p className="text-sm text-secondary-wh40k">
          No visits recorded in this window.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className={step}
              aria-label="Previous interval"
              disabled={!index}
              onClick={() => setIndex(index - 1)}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </Button>
            <div
              className="min-w-0 flex-1 text-center tabular-nums"
              aria-live={hover == null ? 'polite' : 'off'}
              aria-atomic="true"
            >
              <strong className="block text-base">
                {profileCount(current.count)}
              </strong>
              <span className="block text-xs text-secondary-wh40k">
                {intervalLabel.formatRange(
                  Date.parse(current.from),
                  Date.parse(current.until)
                )}
              </span>
            </div>
            <Button
              variant="outline"
              className={step}
              aria-label="Next interval"
              disabled={index === last}
              onClick={() => setIndex(index + 1)}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
          <div className="relative flex h-28 items-stretch rounded-sm border-y border-(--card-border) bg-(--bg-secondary) focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--primary) md:h-24">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-(--card-border)"
            />
            {intervals.map((day, i) => {
              const active = i === highlighted
              return (
                <span
                  key={day.from}
                  aria-hidden="true"
                  className={
                    'relative flex min-w-0 flex-1 items-end justify-center ' +
                    (active
                      ? 'bg-[color-mix(in_srgb,var(--primary)_16%,transparent)]'
                      : '')
                  }
                >
                  {active && (
                    <span className="absolute top-0 h-full border-l border-dashed border-(--text-primary)" />
                  )}
                  {!!day.count && (
                    <span
                      className={
                        'no-transition relative min-h-0.5 w-[80%] max-w-14 rounded-t-sm ' +
                        (active ? 'bg-(--text-primary)' : 'bg-(--accent)')
                      }
                      style={{ height: (day.count / peak) * 100 + '%' }}
                    />
                  )}
                </span>
              )
            })}
            <input
              type="range"
              min={0}
              max={last}
              step={1}
              value={index}
              aria-label="Activity interval"
              aria-valuetext={
                profileCount(selected.count) +
                ' · ' +
                stampFormat.format(Date.parse(selected.from)) +
                ' to ' +
                stampFormat.format(Date.parse(selected.until))
              }
              style={
                {
                  '--bucket-width': 100 / intervals.length + '%'
                } as CSSProperties
              }
              className="absolute inset-0 m-0 size-full cursor-crosshair touch-pan-y appearance-none opacity-0 [&::-moz-range-thumb]:w-(--bucket-width) [&::-webkit-slider-thumb]:h-28 [&::-webkit-slider-thumb]:w-(--bucket-width) [&::-webkit-slider-thumb]:appearance-none"
              onPointerMove={(e) => {
                if (e.pointerType !== 'mouse' || e.buttons) return
                const { x, width } = e.currentTarget.getBoundingClientRect()
                setHover(
                  Math.min(
                    last,
                    Math.max(
                      0,
                      Math.floor(((e.clientX - x) / width) * intervals.length)
                    )
                  )
                )
              }}
              onPointerDown={() => setHover(null)}
              onPointerLeave={() => setHover(null)}
              onKeyDown={() => setHover(null)}
              onChange={(event) => {
                setHover(null)
                setIndex(Number(event.target.value))
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-secondary-wh40k">
            <span>{shortDate.format(start)}</span>
            <span>Peak {countFormat.format(peak)}</span>
            <span>{shortDate.format(end)}</span>
          </div>
        </div>
      )}
    </section>
  )
}
