'use client'

import { useId, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import type { TokenPerformanceData } from '@/app/lib/boss-assignments/token-performance-types'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { buildHeatmap, orderHeatmap, type HeatSort } from './target-heatmap'
import { CompactHeatmap, WideHeatmap } from './HeatmapRows'
import { TargetInspection, type Inspection } from './TargetInspection'

interface PerformanceHeatmapClientProps {
  tokenPerformance: TokenPerformanceData
  includePrimes?: boolean
  onIncludePrimesChange?: (next: boolean) => void
}

const field =
  'block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-base font-medium text-primary-wh40k sm:text-sm'
const small = 'min-w-0 space-y-1 text-xs font-semibold text-secondary-wh40k'
const secondary =
  'inline-flex min-h-11 items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'
const defaultSort: HeatSort = { key: 'score', direction: 'desc' }

export default function PerformanceHeatmapClient({
  tokenPerformance,
  includePrimes,
  onIncludePrimesChange
}: PerformanceHeatmapClientProps) {
  const heading = useId()
  const [sort, setSort] = useState<HeatSort>(defaultSort)
  const [loss, setLoss] = useState(false)
  const [search, setSearch] = useState('')
  const [minimum, setMinimum] = useState('')
  const [focus, setFocus] = useState('')
  const [expanded, setExpanded] = useState(new Set<string>())
  const [inspection, inspect] = useState<Inspection | null>(null)
  const wide = useMediaQuery('(min-width:1024px)')
  const { rows, bosses, loops } = useMemo(
    () => buildHeatmap(tokenPerformance),
    [tokenPerformance]
  )
  const compare = loops.length > 1
  const selected =
    bosses.find((boss) => boss.key === focus) ??
    bosses.find(
      (boss) =>
        !boss.encounter &&
        rows.some((row) => row.entries[boss.key]?.score != null)
    ) ??
    bosses[0]
  if (!selected) return null
  const byBoss = sort.key.startsWith('boss:')
  const column = 'boss:' + selected.key
  const effectiveSort =
    (byBoss && sort.key !== column) || (!compare && sort.key === 'change')
      ? defaultSort
      : sort
  const sortBy = (next: HeatSort) => {
    setSort(next)
    if (next.key.startsWith('boss:')) setFocus(next.key.slice('boss:'.length))
  }
  const players = rows
  const filtered = players.filter(
    (row) =>
      row.tokens >= Number(minimum) &&
      row.name.toLowerCase().includes(search.trim().toLowerCase())
  )
  const ordered = orderHeatmap(filtered, effectiveSort, loss)
  const toggle = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const props = {
    rows: ordered,
    bosses,
    selected,
    sort: effectiveSort,
    sortBy,
    expanded,
    toggle,
    inspect,
    loss,
    compare
  }
  const ascending = effectiveSort.direction === 'asc'
  const previous = loops.at(-2)
  const latest = loops.at(-1)

  const sortFields = (
    <>
      {' '}
      <label className={small}>
        Sort by
        <select
          className={field}
          value={effectiveSort.key}
          onChange={(e) =>
            sortBy({
              key: e.target.value,
              direction: e.target.value === 'name' ? 'asc' : 'desc'
            })
          }
        >
          <option value="score">Overall score</option>
          {wide ? (
            bosses.map((boss) => (
              <option key={boss.key} value={'boss:' + boss.key}>
                {boss.label + ' · ' + (loss ? 'Loss' : 'Score')}
              </option>
            ))
          ) : (
            <option value={column}>
              {loss ? 'Encounter loss' : 'Encounter score'}
            </option>
          )}
          <option value="tokens">Tokens spent</option>
          <option value="encounters">Encounters fought</option>
          {compare && <option value="change">Rank change</option>}
          <option value="name">Player name</option>
        </select>
      </label>
      <button
        type="button"
        className={secondary + ' border border-(--card-border)'}
        aria-label={
          ascending
            ? 'Ascending. Sort descending'
            : 'Descending. Sort ascending'
        }
        onClick={() =>
          sortBy({
            ...effectiveSort,
            direction: ascending ? 'desc' : 'asc'
          })
        }
      >
        {ascending ? (
          <ArrowUp size={17} aria-hidden />
        ) : (
          <ArrowDown size={17} aria-hidden />
        )}
      </button>
    </>
  )
  return (
    <section
      aria-labelledby={heading}
      className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k"
    >
      <div className="space-y-2 p-(--kit-pad)">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 id={heading} className="text-lg font-semibold">
            Target heatmap
          </h2>
          {onIncludePrimesChange && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={includePrimes}
                onChange={(e) => onIncludePrimesChange(e.target.checked)}
                className="size-4 accent-(--accent)"
              />
              Primes
            </label>
          )}
        </div>
        <p className="text-sm text-secondary-wh40k">
          <strong className="text-primary-wh40k">1.00</strong> meets the target.{' '}
          {loss
            ? 'Loss is the shortfall in tokens.'
            : 'Loss appears at 0.15 tokens.'}{' '}
          Select a cell for details.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-0 flex-1 basis-60 items-end gap-2 lg:max-w-md">
            <label className={small + ' flex-1'}>
              Player
              <input
                type="search"
                aria-label="Player filter for heatmap"
                placeholder="Find a player"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={field}
              />
            </label>
            <label className={small + ' w-24'}>
              Min. tokens
              <input
                type="text"
                inputMode="numeric"
                value={minimum}
                placeholder="0"
                onChange={(e) => {
                  if (/^\d*$/.test(e.target.value)) setMinimum(e.target.value)
                }}
                className={field}
              />
            </label>
          </div>
          <SegmentedToggle<'score' | 'loss'>
            label="Encounter metric"
            value={loss ? 'loss' : 'score'}
            options={[
              { label: 'Score', value: 'score' },
              { label: 'Token loss', value: 'loss' }
            ]}
            onChange={(next) => setLoss(next === 'loss')}
            className="w-full sm:w-auto [&_button]:min-h-11"
          />
          {wide && (
            <div className="grid min-w-0 flex-1 basis-52 grid-cols-[minmax(0,1fr)_2.75rem] items-end gap-2">
              {sortFields}
            </div>
          )}
        </div>
        {!wide && (
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem]">
            <label className={small + ' col-span-2 sm:col-span-1'}>
              Encounter
              <select
                className={field}
                value={selected.key}
                onChange={(e) => {
                  const key = e.target.value
                  setFocus(key)
                  if (byBoss) setSort({ ...sort, key: 'boss:' + key })
                }}
              >
                {bosses.map((boss) => (
                  <option key={boss.key} value={boss.key}>
                    {boss.label}
                  </option>
                ))}
              </select>
            </label>
            {sortFields}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-secondary-wh40k">
          <span role="status">
            {filtered.length} of {players.length} players
            {previous != null && latest != null
              ? ' · Rank Δ from loop ' + (previous + 1) + ' to ' + (latest + 1)
              : ''}
          </span>
          {(search || minimum) && (
            <button
              type="button"
              className={secondary}
              onClick={() => {
                setSearch('')
                setMinimum('')
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>
      {ordered.length === 0 ? (
        <p className="p-(--kit-pad) text-sm text-secondary-wh40k">
          No matching players. Try fewer tokens or another name.
        </p>
      ) : wide ? (
        <WideHeatmap {...props} />
      ) : (
        <CompactHeatmap {...props} />
      )}
      {inspection && (
        <TargetInspection value={inspection} onClose={() => inspect(null)} />
      )}
    </section>
  )
}
