'use client'

import { memo, useId, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  SlidersHorizontal,
  X
} from 'lucide-react'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import {
  knownBalance,
  labels,
  levels,
  rankUsage,
  scopeLabel,
  tokenMetricLabel
} from './player-usage'
import { TokenDetails } from './TokenDetails'
import type { PlayerTokens, SortOption } from './types'

interface Props {
  players: PlayerTokens[]
  sortBy: SortOption
  onSortChange: (sort: SortOption) => void
  isAlpha?: boolean
  showForecast?: boolean
  season?: string
  guild?: string
  search?: string
  onSearch?: (query: string) => void
  balance?: number | null
  onBalance?: (balance: number | null) => void
  hasHistory?: boolean
  filters?: ReactNode
  rarities?: Rarity[]
  onReset?: () => void
}
const field =
  'min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-base text-primary-wh40k sm:text-sm'
const icon =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg) aria-expanded:bg-(--hover-bg)'
const textButton =
  'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold hover:underline'
const options: SortOption[] = [
  'total',
  'available',
  'behind',
  'overcapped',
  'efficiency',
  'avgPerLoop',
  'historical',
  'projectedBySeasonEnd'
]

function PlayerTokenChart({
  players,
  sortBy,
  onSortChange,
  isAlpha = false,
  showForecast = false,
  guild,
  season,
  search,
  onSearch,
  balance = null,
  onBalance,
  hasHistory = true,
  filters,
  rarities = [],
  onReset
}: Props) {
  const [term, setTerm] = useState('')
  const [open, show] = useState(false)
  const [ascending, reverse] = useState(false)
  const [active, select] = useState<string | null>(null)
  const [all, showAll] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const disclosure = useRef<HTMLButtonElement>(null)
  const id = useId()
  const query = search ?? term
  const find = onSearch ?? setTerm
  const forecast = showForecast || isAlpha
  const eligible = options.filter((key) => {
    if (key === 'projectedBySeasonEnd') return forecast
    if (!hasHistory && ['historical', 'efficiency', 'avgPerLoop'].includes(key))
      return false
    return true
  })
  const metric = eligible.includes(sortBy) ? sortBy : 'total'
  const ranked = rankUsage(players, metric, ascending)
  const result = ranked.filter(
    ({ player }) =>
      (balance == null || knownBalance(player) === balance) &&
      player.displayName.toLowerCase().includes(query.toLowerCase().trim())
  )
  const filtered = rarities.length > 0 && rarities.length < levels.length
  const totalScale = Math.max(...players.map((p) => p.totalTokens), 1)
  const maximum = Math.max(1, ...ranked.map((row) => row.value ?? 0))
  const shown = all ? result : result.slice(0, 10)
  const projected = metric === 'projectedBySeasonEnd'
  const seasonMetric = [
    'available',
    'behind',
    'overcapped',
    'projectedBySeasonEnd'
  ].includes(metric)
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2 id={id} className="text-lg font-semibold">
          Player usage
        </h2>
        <span role="status" className="text-xs text-secondary-wh40k">
          {result.length} of {players.length} players
        </span>
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 basis-40 gap-1.5">
          <input
            type="search"
            aria-label="Search players"
            placeholder="Search players"
            ref={input}
            className={field + ' flex-1'}
            value={query}
            onChange={(e) => find(e.target.value)}
          />
          {filters && (
            <button
              type="button"
              className={icon}
              ref={disclosure}
              aria-label="Rarity filters"
              aria-expanded={open}
              aria-controls={id + '-rarities'}
              onClick={() => show((v) => !v)}
            >
              <SlidersHorizontal size={17} aria-hidden />
            </button>
          )}
        </div>
        <div className="flex min-w-0 flex-1 basis-52 items-center gap-1.5 sm:max-w-72">
          <select
            className={
              field +
              ' flex-1 [--select-arrow-space:1.8rem] [background-position:right_4px_center]'
            }
            aria-label="Sort players by"
            value={metric}
            onChange={(e) => {
              onSortChange(e.target.value as SortOption)
              reverse(false)
            }}
          >
            {eligible.map((key) => (
              <option key={key} value={key}>
                {labels[key]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={
              ascending
                ? 'Ascending. Sort descending'
                : 'Descending. Sort ascending'
            }
            onClick={() => reverse((v) => !v)}
            className={icon}
          >
            {ascending ? (
              <ArrowUp size={16} aria-hidden />
            ) : (
              <ArrowDown size={16} aria-hidden />
            )}
          </button>
        </div>
      </div>
      <div
        className="mt-2 space-y-2"
        hidden={!open || !filters}
        id={id + '-rarities'}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            show(false)
            disclosure.current?.focus()
          }
        }}
      >
        {filters}
        <p className="text-xs text-secondary-wh40k">
          Rarities filter battle counts, damage, history and the recap.
          Availability and pace always cover the full season.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-1 text-xs text-secondary-wh40k">
        <span className="py-2">
          {scopeLabel(rarities)}
          {seasonMetric && filtered ? ' · Sorted on full season' : ''}
        </span>
        {filtered && (
          <button type="button" className={textButton} onClick={onReset}>
            Reset rarities
          </button>
        )}
        {balance !== null && (
          <button
            type="button"
            className={textButton}
            onClick={() => onBalance?.(null)}
            aria-label={'Clear ' + balance + ' ready filter'}
          >
            {balance} ready
            <X aria-hidden size={14} />
          </button>
        )}
        {query && (
          <button
            type="button"
            className={textButton}
            onClick={() => {
              find('')
              input.current?.focus()
            }}
          >
            Clear search
          </button>
        )}
      </div>
      {projected && (
        <p className="mb-2 text-xs text-secondary-wh40k">
          The estimate includes tokens you can spend before season end.
          Parentheses show refills possible without spending. A dash means no
          forecast.
        </p>
      )}
      {!shown.length ? (
        <p className="border-t border-(--card-border) py-3 text-sm text-secondary-wh40k">
          No matching players. Clear a filter to see more.
        </p>
      ) : (
        <>
          <div
            aria-hidden
            className={
              grid +
              ' rounded-lg border border-(--card-border) bg-(--surface-well) px-2 py-1.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k'
            }
          >
            <span>#</span>
            <span>Player</span>
            <span className="max-lg:hidden">Tokens used by rarity</span>
            <span className="text-center">Ready</span>
            <span className="text-right wrap-anywhere">{labels[metric]}</span>
            <span />
          </div>
          <ol className="divide-y divide-(--card-border) tabular-nums">
            {shown.map(({ player, value, rank }) => {
              const ready = knownBalance(player)
              const expanded = active === player.userId
              const projection = projected ? player.projection : null
              const text = projection
                ? projection.tokens_at_season_end +
                  ' (+' +
                  projection.tokens_will_regen +
                  ')'
                : tokenMetricLabel(value, metric)
              return (
                <li
                  key={player.userId}
                  className="min-w-0"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && expanded) {
                      select(null)
                      e.currentTarget.querySelector('button')?.focus()
                    }
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => select(expanded ? null : player.userId)}
                    className={
                      grid +
                      ' group min-h-14 w-full rounded-lg px-1 py-2 text-left text-sm hover:bg-(--hover-bg) aria-expanded:bg-(--hover-bg)'
                    }
                  >
                    <span className="text-xs text-secondary-wh40k">{rank}</span>
                    <span className="min-w-0 font-semibold wrap-anywhere">
                      {player.displayName}
                    </span>
                    <span
                      aria-hidden
                      className="flex h-1.5 overflow-hidden rounded-full bg-(--hover-bg) max-lg:hidden"
                    >
                      <span
                        className="flex h-full overflow-hidden rounded-full bg-(--card-border)"
                        style={{
                          width: (100 * player.totalTokens) / totalScale + '%'
                        }}
                      >
                        {levels.map((level) => (
                          <span
                            key={level.key}
                            className="h-full"
                            style={{
                              width:
                                (100 * player.tokensByRarity[level.key]) /
                                  Math.max(player.totalTokens, 1) +
                                '%',
                              backgroundColor: level.color
                            }}
                          />
                        ))}
                      </span>
                    </span>
                    <span className="text-center text-xs font-semibold">
                      <span className="sr-only">Ready </span>
                      {ready == null ? '—' : ready + '/3'}
                      <span
                        className="mt-1 flex justify-center gap-0.5"
                        aria-hidden
                      >
                        {[1, 2, 3].map((i) => (
                          <span
                            key={i}
                            className={
                              'h-1 w-2 rounded-xs ' +
                              (i > (ready ?? 0)
                                ? 'bg-(--card-border)'
                                : ready === 3
                                  ? 'bg-orange-500'
                                  : 'bg-(--accent)')
                            }
                          />
                        ))}
                      </span>
                    </span>
                    <span className="min-w-0 text-right">
                      <span className="sr-only">{labels[metric]} </span>
                      <span className="block font-bold wrap-anywhere">
                        {text}
                      </span>
                      {projection?.will_cap && (
                        <span className="block text-xs font-medium">
                          At risk
                        </span>
                      )}
                      <span
                        className="mt-1 block h-1 overflow-hidden rounded-full bg-(--card-border) lg:hidden"
                        aria-hidden
                      >
                        <span
                          className="ml-auto block h-full rounded-full bg-(--accent)"
                          style={{
                            width: ((value ?? 0) / maximum) * 100 + '%'
                          }}
                        />
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden
                      className="size-4 text-secondary-wh40k group-aria-expanded:rotate-180 motion-safe:transition-transform"
                    />
                  </button>
                  {expanded && (
                    <TokenDetails
                      player={player}
                      guild={guild}
                      season={season}
                      hasHistory={hasHistory}
                      showForecast={forecast}
                    />
                  )}
                </li>
              )
            })}
          </ol>
          {result.length > 10 && (
            <button
              type="button"
              className={
                textButton +
                ' w-full justify-center border-t border-(--card-border)'
              }
              aria-expanded={all}
              onClick={() => {
                showAll(!all)
                if (all) input.current?.focus()
              }}
            >
              {all ? 'Show first 10' : 'Show all ' + result.length + ' players'}
            </button>
          )}
        </>
      )}
    </section>
  )
}
const grid =
  'grid min-w-0 grid-cols-[1rem_minmax(0,1fr)_2.5rem_4.25rem_1rem] items-center gap-x-1.5 sm:grid-cols-[2rem_minmax(0,1fr)_4rem_7rem_1.5rem] lg:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.25fr)_5rem_8rem_1.5rem] sm:gap-x-3'
export default memo(PlayerTokenChart)
