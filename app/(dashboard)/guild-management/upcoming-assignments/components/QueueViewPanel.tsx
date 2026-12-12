'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ChevronsLeft,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight
} from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/utils/bossNames'
import { AssignedAttackersTable } from './AssignedAttackersTable'
import {
  CurrentBossAssignmentsPanel,
  type LiveStage
} from './CurrentBossAssignmentsPanel'
import {
  orderedStages,
  projectedLineup,
  stageKey,
  type Stage
} from './assignment-stage'
import type {
  SolverResponse,
  TokenPerformanceData,
  PerformanceData
} from '../types'
import { Spinner, ClientDate } from '@tacticus/ui-kit'

interface QueueViewPanelProps {
  season: string
  data: SolverResponse | null
  live: LiveStage | null
  loading: boolean
  error: string | null
  isStale: boolean
  onRefresh: () => void
  avatarMap?: Map<string, string | null>
  guildCode?: string
  tokenPerformance?: TokenPerformanceData
  performanceData?: PerformanceData
  liveLoading?: boolean
  liveError?: boolean
  attacksMissing?: boolean
  balancesMissing?: boolean
  playersMissing?: boolean
  catalogMissing?: boolean
}

function StageRail({
  stages,
  active,
  select,
  id
}: {
  stages: Stage[]
  active: Stage
  select: (stage: Stage) => void
  id: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const index = stages.indexOf(active)
  const key = stageKey(active)
  const first = stages[0]!
  // Limit scrolling to this rail. Selecting a stage should never move the whole report.
  useEffect(() => {
    const rail = ref.current
    const button = rail?.querySelector('button[aria-selected=true]')
    if (!rail || !button) return
    function fitStages(track: HTMLDivElement, selected: Element) {
      const box = track.getBoundingClientRect()
      if (!box.width) return
      const step = parseFloat(window.getComputedStyle(track).columnGap) || 0
      const compact =
        window.getComputedStyle(selected).flexDirection === 'column'
      const minWidth = compact ? 60 : 94
      const count = Math.max(
        1,
        Math.min(
          stages.length,
          Math.floor((box.width + step) / (minWidth + step))
        )
      )
      track.style.setProperty(
        '--stage-size',
        (box.width + step) / count - step + 'px'
      )
      const rect = selected.getBoundingClientRect()
      if (rect.right > box.right + 1) track.scrollLeft += rect.right - box.right
      else if (rect.left < box.left - 1)
        track.scrollLeft += rect.left - box.left
    }
    fitStages(rail, button)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => fitStages(rail, button))
    observer.observe(rail)
    return () => observer.disconnect()
  }, [key, index, stages.length])
  function choose(n: number, focus = false) {
    const target = stages[n]
    if (!target) return
    select(target)
    if (focus)
      ref.current?.querySelectorAll('button')[n]?.focus({ preventScroll: true })
  }
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Previous stage"
        className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-(--card-border) bg-(--card-bg) text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50"
        onClick={() => choose(index - 1)}
        disabled={index === 0}
      >
        <ChevronLeft aria-hidden className="size-5" />
      </button>
      <div
        ref={ref}
        role="tablist"
        aria-label="Boss stages"
        className="scrollbar-hide flex min-w-0 flex-1 snap-x snap-mandatory gap-1.5 overflow-x-auto"
      >
        {stages.map((stage, i) => {
          const name = stage.name ? getBossDisplayName(stage.name) : 'Boss'
          const selected = stage === active
          return (
            <button
              type="button"
              role="tab"
              key={stageKey(stage)}
              id={id + '-' + stageKey(stage)}
              aria-controls={id}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="no-transition relative flex min-h-14 w-[var(--stage-size,4rem)] shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-0.5 sm:px-1.5 py-1 text-xs text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-offset-[-3px] aria-selected:border-(--accent) aria-selected:bg-[color-mix(in_srgb,var(--accent)_13%,var(--card-bg))] aria-selected:ring-1 aria-selected:ring-(--accent) aria-selected:ring-inset sm:flex-row sm:gap-2"
              onClick={() => choose(i)}
              onKeyDown={(event) => {
                const n =
                  event.key === 'ArrowRight'
                    ? (i + 1) % stages.length
                    : event.key === 'ArrowLeft'
                      ? (i - 1 + stages.length) % stages.length
                      : event.key === 'Home'
                        ? 0
                        : event.key === 'End'
                          ? stages.length - 1
                          : null
                if (n !== null) {
                  event.preventDefault()
                  choose(n, true)
                }
              }}
            >
              {stage.name && (
                <span aria-hidden className="shrink-0">
                  <BossPortrait
                    bossName={stage.name}
                    variant="icon"
                    size="small"
                    showLoadingState={false}
                  />
                </span>
              )}
              <span className="whitespace-nowrap font-semibold tabular-nums max-sm:text-micro sm:text-left">
                {stage.stageCode}{' '}
                <span className="font-medium text-secondary-wh40k sm:block">
                  Loop {stage.loopIndex}
                </span>
                <span className="sr-only">
                  {' '}
                  · {name}
                  {stage.current ? ' · Current' : ''}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        aria-label="Next stage"
        onClick={() => choose(index + 1)}
        disabled={index === stages.length - 1}
        className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-(--card-border) bg-(--card-bg) text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50"
      >
        <ChevronRight aria-hidden className="size-5" />
      </button>
      {index > 0 && first.current && (
        <button
          type="button"
          className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-semibold hover:bg-(--hover-bg)"
          onClick={() => choose(0, true)}
        >
          <ChevronsLeft aria-hidden className="size-4" />
          <span className="max-sm:sr-only">Current</span>
        </button>
      )}
    </div>
  )
}

const emptyAvatars = new Map<string, string | null>()
export function QueueViewPanel({
  data,
  season,
  loading,
  error,
  isStale,
  onRefresh,
  avatarMap = emptyAvatars,
  guildCode,
  tokenPerformance,
  performanceData,
  live,
  liveLoading = false,
  liveError = false,
  attacksMissing = false,
  balancesMissing = false,
  playersMissing = false,
  catalogMissing = false
}: QueueViewPanelProps) {
  const id = useId()
  const [status, filter] = useState('all')
  const [selected, select] = useState<string | null>(null)
  const stages = orderedStages(
    live,
    data?.sequence ?? [],
    data?.stage_assignments ?? []
  )
  const stage =
    stages.find((candidate) => stageKey(candidate) === selected) ?? stages[0]
  const current = stage?.current
  const key = stage ? stageKey(stage) : null
  const selectStage = (next: Stage) =>
    select(next.current ? null : stageKey(next))
  const incomplete = [
    liveError ? 'boss status' : '',
    attacksMissing ? 'attack history' : '',
    balancesMissing ? 'token balances' : '',
    playersMissing ? 'player assignments' : '',
    catalogMissing ? 'boss details' : '',
    error ? 'projection' : ''
  ].filter(Boolean)
  const busy = loading || liveLoading
  const rows =
    current?.rows ??
    (stage?.estimate
      ? projectedLineup(
          stage.estimate,
          stage.assignments,
          data?.player_budgets,
          tokenPerformance,
          performanceData
        )
      : [])
  const stale = isStale && !!data
  const refresh = (
    <button
      type="button"
      onClick={onRefresh}
      disabled={busy}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-60"
    >
      <RefreshCw
        aria-hidden
        className={'size-4 ' + (busy ? 'motion-safe:animate-spin' : '')}
      />
      {busy ? 'Refreshing…' : incomplete.length ? 'Retry' : 'Refresh'}
    </button>
  )
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-sm text-primary-wh40k">
      {incomplete.length > 0 && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-l-2 border-(--warning) pl-2 text-sm"
        >
          <p>
            Couldn’t refresh {incomplete.join(', ')}.{' '}
            {stale ? 'Showing the previous plan. ' : ''}Some values may be
            missing or out of date.
          </p>
          {refresh}
        </div>
      )}
      {!live && !liveLoading && !liveError && (
        <p
          role="status"
          className="border-l-2 border-(--accent) pl-2 text-sm text-secondary-wh40k"
        >
          No live boss yet. Sync the guild to see current turns.
          {stage ? ' Showing projections only.' : ''}
        </p>
      )}
      {data?.planFreshness &&
        data.planFreshness.liveTokensSource !== 'live_api' && (
          <p
            className="border-l-2 border-(--warning) pl-2 text-sm"
            role="status"
          >
            Live balances were unavailable when this plan was calculated. It
            uses the last synced balances.
          </p>
        )}
      {stages.length > 1 && stage && (
        <StageRail
          id={id}
          stages={stages}
          active={stage}
          select={selectStage}
        />
      )}
      {stage ? (
        <div
          role={stages.length > 1 ? 'tabpanel' : undefined}
          aria-labelledby={stages.length > 1 ? id + '-' + key : undefined}
          id={id}
          className="space-y-(--kit-gap)"
        >
          <CurrentBossAssignmentsPanel
            status={status}
            filter={filter}
            stage={stage}
            rows={rows}
            attacksMissing={attacksMissing}
            stale={liveError}
            loading={!!current && liveLoading}
          />
          <AssignedAttackersTable
            status={status}
            filter={filter}
            action={!incomplete.length && refresh}
            rows={rows}
            context={{
              season,
              live: !!current,
              attacksMissing,
              avatarMap,
              guildCode
            }}
            stageId={stageKey(stage)}
            loading={!!current && liveLoading}
          />
        </div>
      ) : busy ? (
        <div
          role="status"
          className="flex items-center justify-center gap-3 p-6"
        >
          <Spinner size="md" />
          Loading assignments…
        </div>
      ) : (
        !incomplete.length && (
          <p className="px-2 text-secondary-wh40k">
            No projected stages for this season.
          </p>
        )
      )}
      {data?.planFreshness && (
        <details className="rounded-lg border border-(--card-border) bg-(--card-bg) px-(--kit-pad)">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            Data behind this plan
          </summary>
          <dl className="grid gap-2 border-t border-(--card-border) py-2 sm:grid-cols-3">
            {[
              ['Last battle started', data.planFreshness.battleDataAsOf],
              ['Last member sync', data.planFreshness.memberSyncMaxAt],
              ['Live balances checked', data.planFreshness.liveTokensCalledAt]
            ].map(([label, date]) => (
              <div key={label}>
                <dt className="text-xs text-secondary-wh40k">{label}</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {date && Number.isFinite(Date.parse(date)) ? (
                    <ClientDate date={date} format="full" />
                  ) : (
                    'Unavailable'
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-secondary-wh40k">
        <div role="status">
          {data?.metrics
            ? data.metrics.totalTokensPlanned +
              ' planned turns · ' +
              data.metrics.projectedStages +
              ' stages'
            : busy
              ? 'Refreshing the queue…'
              : 'Automatic assignments'}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Link
            href={
              '/boss-assignments/targets?season=' + encodeURIComponent(season)
            }
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold text-primary-wh40k underline underline-offset-4 hover:bg-(--hover-bg)"
          >
            Targets <ArrowUpRight aria-hidden className="size-4" />
          </Link>
          {!incomplete.length && (
            <div className={stage ? 'sm:hidden' : undefined}>{refresh}</div>
          )}
        </div>
      </div>
    </div>
  )
}
