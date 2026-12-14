'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import {
  type buildHours,
  clockTime,
  hourLabel,
  zoneLabel
} from './activity-hours'

const counts = new Intl.NumberFormat('en-US')
export function ActivityProfile({
  chart,
  offset
}: {
  chart: ReturnType<typeof buildHours>
  offset: number
}) {
  const { hours, peak, peakCount, total, max } = chart
  const [active, setActive] = useState(peak)
  const selected = hours[active]!
  const time = hourLabel(selected.start)
  const next = (step: number) => setActive((prev) => (prev + 24 + step) % 24)
  const peakLabel =
    peakCount > 1
      ? peakCount + ' hours tied for peak'
      : 'Peak at ' + clockTime(hours[peak]!.start)
  const amount =
    counts.format(selected.count) +
    (selected.count === 1 ? ' battle' : ' battles')
  const control =
    'inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-(--card-border) hover:bg-(--hover-bg)'
  return (
    <Panel className="tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 className="text-base font-semibold">Battle activity</h2>
        <p className="text-sm text-secondary-wh40k">
          {counts.format(total)} {total === 1 ? 'battle' : 'battles'} ·{' '}
          {zoneLabel(offset)}
        </p>
      </div>
      <div className="my-3 flex items-center justify-between gap-1">
        <button
          type="button"
          className={control}
          aria-label="Previous hour"
          onClick={() => next(-1)}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 text-center" role="status" aria-atomic="true">
          <div className="text-xl font-bold tracking-tight sm:text-2xl">
            {time}
          </div>
          <div className="flex flex-wrap items-baseline justify-center gap-x-1 text-sm text-secondary-wh40k">
            <strong className="text-primary-wh40k">{amount}</strong> ·{' '}
            {selected.percent}%
          </div>
        </div>
        <button
          type="button"
          aria-label="Next hour"
          className={control}
          onClick={() => next(1)}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="relative rounded-md focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-(--primary)">
        <div aria-hidden="true" className="relative">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-(--card-border)" />
          <div className="relative grid h-32 grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-0.5 border-b border-(--card-border) sm:h-44 sm:gap-1.5 lg:h-52">
            {hours.map(({ utc, count }, i) => (
              <div
                key={utc}
                className={
                  'relative flex h-full items-end justify-center rounded-t-sm ' +
                  (active === i
                    ? 'bg-[color-mix(in_srgb,var(--primary)_12%,transparent)]'
                    : '')
                }
              >
                <div
                  className={
                    'w-full max-w-9 rounded-t-sm ' +
                    (active === i
                      ? 'bg-(--primary) ring-2 ring-(--text-primary) ring-offset-1 ring-offset-(--card-bg)'
                      : count === max
                        ? 'bg-(--primary)'
                        : 'bg-[color-mix(in_srgb,var(--primary)_55%,var(--card-border))]')
                  }
                  style={{
                    height: count
                      ? 'max(3px,' + (100 * count) / max + '%)'
                      : '2px',
                    opacity: !count && active !== i ? 0 : 1
                  }}
                />
              </div>
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="mt-2 grid grid-cols-4 text-xs text-secondary-wh40k sm:grid-cols-8"
        >
          {hours
            .filter((_, i) => i % 3 === 0)
            .map(({ start }, i) => (
              <span key={start} className={i % 2 ? 'hidden sm:block' : ''}>
                {clockTime(start)}
              </span>
            ))}
        </div>
        <input
          type="range"
          min={0}
          max={23}
          step={1}
          value={active}
          onChange={(e) => setActive(e.target.valueAsNumber)}
          aria-label="Inspect hour"
          aria-valuetext={
            time + ' · ' + amount + ' · ' + selected.percent + '%'
          }
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-sm">
        <button
          type="button"
          className="min-h-11 font-semibold underline decoration-(--primary) underline-offset-4"
          onClick={() => setActive(peak)}
        >
          {peakLabel}
        </button>
        <p className="text-xs text-secondary-wh40k">
          Select an hour or use the arrows
        </p>
      </div>
      <details className="group mt-2 border-t border-(--card-border)">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold">
          All 24 hours
          <ChevronDown
            className="size-4 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <table className="w-full text-right text-sm">
          <caption className="sr-only">
            Hourly battles, {zoneLabel(offset)}
          </caption>
          <thead className="text-xs text-secondary-wh40k">
            <tr>
              <th scope="col" className="py-2 text-left">
                Hour
              </th>
              <th scope="col">Battles</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {hours.map(({ utc, start, count, percent }) => (
              <tr
                key={utc}
                className={
                  'border-t border-(--card-border) ' +
                  (count === max ? 'bg-(--hover-bg) font-bold' : '')
                }
              >
                <th className="py-2 text-left font-medium" scope="row">
                  {hourLabel(start)}
                </th>
                <td>{counts.format(count)}</td>
                <td>{percent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="text-xs text-secondary-wh40k">
        Hours use the current UTC offset. Battle history doesn’t indicate who is
        online now.
      </p>
    </Panel>
  )
}
