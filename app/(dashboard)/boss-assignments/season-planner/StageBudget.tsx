'use client'

import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  stageBudgetTokens,
  type CumulativeFeasibilityRow
} from '@/app/lib/season-forecast/boss-feasibility-math'
import { passName, quietClass } from './plan-controls'

interface Props {
  rows: CumulativeFeasibilityRow[]
  reachable: number
  spendable: number
}

function balance(delta: number) {
  if (delta === 0) return 'Exactly on budget'
  return (
    formatNumber(Math.abs(delta)) +
    (Math.abs(delta) === 1 ? ' token' : ' tokens') +
    (delta < 0 ? ' short' : ' left')
  )
}

export default function StageBudget({ rows, reachable, spendable }: Props) {
  const slider = useRef<HTMLInputElement>(null)
  const first = Math.max(0, reachable)
  const [inspected, setInspected] = useState(first)
  const selected = Math.min(rows.length - 1, inspected)
  const row = rows[selected]
  if (!row) return null
  const { entry, cumulative } = row
  const name = getBossDisplayName(entry.encounters.main.bossName)
  const diff = spendable - cumulative
  const charge = stageBudgetTokens(entry)
  const tallest = Math.max(
    1,
    ...rows.map((row) => stageBudgetTokens(row.entry))
  )
  const position = 'Stage ' + (selected + 1) + ' of ' + rows.length
  return (
    <div className="my-3 space-y-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-(--kit-pad)">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-secondary-wh40k tabular-nums">
        <span className="text-sm font-bold text-primary-wh40k">
          {reachable + 1} of {rows.length} stages in budget
        </span>
        <span>{formatNumber(spendable)} spendable tokens</span>
      </div>
      <div
        className="flex min-w-0 items-center gap-3"
        role="status"
        aria-atomic="true"
      >
        <span aria-hidden="true" className="shrink-0">
          <BossPortrait size="medium" bossName={name} className="size-14!" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-secondary-wh40k">
            {position} · {passName(entry.loopIndex)}
          </p>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <strong className="min-w-0 text-base text-primary-wh40k wrap-anywhere">
              {entry.stageCode} · {name}
            </strong>
            <strong className="text-sm text-primary-wh40k tabular-nums">
              {balance(diff)}
            </strong>
          </div>
          <p className="text-xs text-secondary-wh40k tabular-nums">
            {formatNumber(charge)} for this stage · {formatNumber(cumulative)}{' '}
            total
          </p>
        </div>
      </div>
      {rows.length > 1 ? (
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            aria-label="Previous budget stage"
            disabled={selected === 0}
            className={quietClass}
            onClick={() => setInspected(selected - 1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <div className="relative h-14 min-w-0 flex-1 rounded-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--primary)">
            <div
              aria-hidden="true"
              className={
                'pointer-events-none absolute inset-x-0 top-0 flex h-9 items-end ' +
                (rows.length < 60 ? 'gap-0.5' : '')
              }
            >
              {rows.map(({ entry: target }, i) => (
                <span
                  key={target.stageCode + '-' + target.loopIndex}
                  style={{
                    height:
                      Math.max(5, (stageBudgetTokens(target) / tallest) * 100) +
                      '%'
                  }}
                  className={
                    'flex-1 rounded-t-xs ' +
                    (selected === i
                      ? 'bg-(--accent) outline-1 outline-(--text-primary)'
                      : i <= reachable
                        ? 'bg-[color-mix(in_srgb,var(--accent)_55%,var(--card-bg))]'
                        : 'border border-(--card-border) bg-(--card-bg)')
                  }
                />
              ))}
            </div>
            <input
              type="range"
              ref={slider}
              style={{
                paddingInline: 'max(0px, calc(' + 50 / rows.length + '% - 8px))'
              }}
              aria-label="Inspect a remaining stage"
              min={1}
              max={rows.length}
              step={1}
              value={selected + 1}
              aria-valuetext={
                position +
                ', ' +
                entry.stageCode +
                ' ' +
                name +
                ', ' +
                balance(diff)
              }
              onChange={(event) => setInspected(Number(event.target.value) - 1)}
              className="absolute inset-x-0 bottom-0 h-11 w-full cursor-pointer appearance-none bg-transparent accent-(--accent) outline-hidden [padding-top:26px] [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-(--card-border) [&::-webkit-slider-thumb]:-mt-1.5 [&::-moz-range-track]:bg-(--card-border)"
            />
          </div>
          <button
            type="button"
            aria-label="Next budget stage"
            disabled={selected === rows.length - 1}
            className={quietClass}
            onClick={() => setInspected(selected + 1)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {rows.length > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-secondary-wh40k">
          <span>Bar height shows tokens per stage.</span>
          {selected !== first ? (
            <button
              type="button"
              className="min-h-11 font-semibold text-primary-wh40k underline"
              onClick={() => {
                setInspected(first)
                slider.current?.focus()
              }}
            >
              Back to {reachable < 0 ? 'first stage' : 'budget limit'}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
