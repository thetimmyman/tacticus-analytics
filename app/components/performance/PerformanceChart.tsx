'use client'

import { useId, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Rows3, Search, X } from 'lucide-react'
import type { PlayerAggregateRow } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { displayResult, scoreLabel, targetBand } from './performance-display'
import { MemberResult, type MemberScope } from './MemberResult'
import type {
  CompareMode,
  PerformanceMode,
  PreparedPerformanceSummary
} from './types'

interface PerformanceChartProps {
  compareMode: CompareMode
  performanceMode: PerformanceMode
  tokenModeActive: boolean
  showChartLines: boolean
  onToggleChartLines: () => void
  playerSummaries: PreparedPerformanceSummary[]
  chartMax: number
  getBarColor: (value: number) => string
  targets?: ReadonlyMap<string, PlayerAggregateRow>
  scope?: MemberScope
}

// Keep a common domain and a visible baseline, even for a single search result.
function ScoreTrack({
  value,
  target,
  limit,
  fill
}: {
  value: number | null
  target: boolean
  limit: number
  fill: string
}) {
  const origin = target ? 100 / limit : 50
  const extent =
    value == null
      ? 0
      : Math.min(100, (Math.abs(value) / limit) * (target ? 100 : 50))
  const start = target
    ? 0
    : value != null && value < 0
      ? origin - extent
      : origin
  const band = targetBand(value)
  return (
    <span aria-hidden className="relative flex h-4 min-w-0 flex-1 items-center">
      <span className="absolute inset-x-0 h-2 rounded-full bg-[color-mix(in_srgb,var(--text-secondary)_12%,transparent)]" />
      {value != null && (
        <span
          className={
            'absolute h-2 rounded-full ' + (target ? band.color : fill)
          }
          title={
            target
              ? 'Target-weighted score: ' +
                value.toFixed(2) +
                ' - ' +
                band.label
              : undefined
          }
          style={{
            left: start + '%',
            width: extent + '%',
            minWidth: extent > 0 ? 2 : 0
          }}
        />
      )}
      <span
        style={{ left: origin + '%' }}
        className="absolute h-4 w-px bg-(--text-secondary)"
      />
    </span>
  )
}

export function PerformanceChart({
  compareMode,
  performanceMode,
  tokenModeActive,
  showChartLines,
  onToggleChartLines,
  playerSummaries,
  chartMax,
  getBarColor,
  targets,
  scope
}: PerformanceChartProps) {
  const [query, search] = useState('')
  const [active, select] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const details = useId()
  const wide = useMediaQuery('(min-width: 1280px)')
  const target = performanceMode === 'target-weighted'
  const cluster = compareMode.startsWith('cluster')
  const ranked = playerSummaries
    .map((player, index) => ({
      player,
      index,
      score: displayResult(player, target, targets)
    }))
    .sort((a, b) => {
      if (a.score == null || b.score == null)
        return (
          Number(a.score == null) - Number(b.score == null) || a.index - b.index
        )
      return (
        b.player.performanceValue - a.player.performanceValue ||
        a.index - b.index
      )
    })
    .map((row, index) => ({
      ...row,
      rank: index + 1,
      key: row.player.playerId || row.player.displayName
    }))
  const term = query.trim().toLowerCase()
  const visible = term
    ? ranked.filter((row) =>
        row.player.displayName.toLowerCase().includes(term)
      )
    : ranked
  const selected =
    visible.find((r) => r.key === active) ?? (wide ? visible[0] : undefined)
  const limit = target
    ? Math.max(
        1.5,
        ...ranked.map((row) => Math.ceil((row.score ?? 0) * 10) / 10)
      )
    : Math.max(1, Math.ceil(chartMax / 10) * 10)
  const reference = target
    ? 'Target 1.00'
    : (cluster ? 'Cluster' : 'Guild') + ' average'
  const SelectedIcon = wide ? ChevronRight : ChevronDown
  const detail = selected && (
    <MemberResult
      player={selected.player}
      rank={selected.rank}
      score={selected.score}
      metric={targets?.get(selected.player.playerId ?? '')}
      mode={performanceMode}
      compareMode={compareMode}
      tokenModeActive={tokenModeActive}
      scope={scope}
    />
  )
  return (
    <section
      className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k"
      aria-label="Player rankings"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2 p-(--kit-pad)">
        <h2 className="sr-only sm:not-sr-only sm:mr-auto sm:text-base sm:font-bold sm:tracking-tight">
          Rankings
        </h2>
        <div className="relative min-w-0 flex-1 sm:max-w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            aria-hidden
          />
          <input
            type="search"
            ref={field}
            aria-label="Find a player"
            placeholder="Find a player"
            value={query}
            onChange={(event) => search(event.currentTarget.value)}
            className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-9 pr-11 text-sm text-primary-wh40k placeholder:text-secondary-wh40k [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-lg hover:bg-(--hover-bg)"
              type="button"
              aria-label="Clear search"
              onClick={() => {
                search('')
                field.current?.focus()
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <button
          type="button"
          title={showChartLines ? 'Hide lines' : 'Show lines'}
          aria-pressed={showChartLines}
          onClick={onToggleChartLines}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2 text-xs font-semibold hover:inset-ring-1 aria-pressed:bg-(--hover-bg)"
        >
          <Rows3 className="size-4" aria-hidden />
          <span className="sr-only min-[370px]:not-sr-only">
            {showChartLines ? 'Hide lines' : 'Show lines'}
          </span>
        </button>
      </div>
      <div className="grid min-w-0 items-start gap-2 px-(--kit-pad) pb-(--kit-pad) xl:grid-cols-[minmax(0,1.75fr)_minmax(18rem,1fr)] xl:gap-5">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center justify-between gap-2 border-b border-(--card-border) px-1.5 pb-2 text-xs font-medium text-secondary-wh40k sm:gap-3">
            <span className="hidden w-5 sm:block" aria-hidden />
            <div className="flex min-w-0 flex-1 items-center justify-between gap-x-3 sm:grid sm:grid-cols-[minmax(8rem,1fr)_1.3fr]">
              <span role="status">
                {term ? visible.length + ' of ' : ''}
                {ranked.length} {ranked.length === 1 ? 'player' : 'players'}
              </span>
              <span className="flex items-center justify-between gap-1 tabular-nums">
                <span className="hidden sm:inline">
                  {target ? 0 : '−' + limit + '%'}
                </span>
                <span className="font-semibold text-primary-wh40k">
                  {reference}
                </span>
                <span className="hidden sm:inline">
                  {target ? limit.toFixed(2) : '+' + limit + '%'}
                </span>
              </span>
            </div>
            <span
              className={
                'hidden text-right sm:block ' + (target ? 'w-22' : 'w-16')
              }
            >
              {target ? 'Score' : 'Change'}
            </span>
            <span aria-hidden className="hidden size-4 sm:inline-block" />
          </div>
          {visible.length ? (
            <ol
              role="list"
              className={
                showChartLines ? 'divide-y divide-(--card-border)' : ''
              }
            >
              {visible.map(({ player, score, key, rank, index }) => {
                const current = selected?.key === key
                const band = targetBand(score)
                return (
                  <li key={key + '-' + index} className="min-w-0">
                    <button
                      type="button"
                      aria-expanded={wide ? undefined : current}
                      aria-pressed={wide ? current : undefined}
                      aria-controls={current ? details : undefined}
                      onClick={() => select(!wide && current ? null : key)}
                      className={
                        'group flex min-h-12 w-full min-w-0 items-center gap-2 rounded-lg px-1.5 py-2 text-left tabular-nums hover:bg-(--hover-bg) sm:gap-3 ' +
                        (current
                          ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] inset-ring-1 inset-ring-(--accent)'
                          : '')
                      }
                    >
                      <span className="w-5 shrink-0 text-center text-xs font-semibold text-secondary-wh40k">
                        <span className="sr-only">Rank </span>
                        <span>{rank}</span>
                      </span>
                      <span className="grid min-w-0 flex-1 items-center gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(8rem,1fr)_1.3fr]">
                        <span className="min-w-0 text-sm font-semibold wrap-anywhere">
                          {player.displayName}
                        </span>
                        <ScoreTrack
                          target={target}
                          value={score}
                          limit={limit}
                          fill={score == null ? '' : getBarColor(score)}
                        />
                      </span>
                      <span
                        className={
                          'shrink-0 text-right text-sm font-bold ' +
                          (target ? 'w-22' : 'w-16')
                        }
                      >
                        {scoreLabel(score, target)}
                        {target && (
                          <span className="block text-xs font-normal text-secondary-wh40k">
                            {band.label}
                          </span>
                        )}
                      </span>
                      <SelectedIcon
                        aria-hidden
                        className={
                          'size-4 shrink-0 text-secondary-wh40k ' +
                          (current && !wide ? 'rotate-180' : '')
                        }
                      />
                    </button>
                    {!wide && current && (
                      <div id={details} className="my-1.5">
                        {detail}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="p-5 text-center text-sm font-semibold">
              No matching players
            </p>
          )}
        </div>
        {wide && detail && (
          <div id={details} className="sticky top-16 min-w-0">
            {detail}
          </div>
        )}
      </div>
    </section>
  )
}
