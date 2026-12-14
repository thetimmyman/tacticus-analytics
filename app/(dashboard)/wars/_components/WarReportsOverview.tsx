'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Button, PageHeader, Panel, Stat } from '@tacticus/ui-kit'
import { RefreshCw } from 'lucide-react'
import { MarginMeter } from './MarginMeter'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { formatUtcDateShort } from '@/app/lib/season-date/date-format'
import { WarMatchCard } from './WarMatchCard'
import {
  calculateWarStats,
  knownOpponent,
  scoreMargin,
  warHistory,
  type WarMatch
} from './war-reports-model'
import { useWarReportsData } from './useWarReportsData'
import WarsListClient from './WarsListClient'

const signed = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' })
const compact = new Intl.NumberFormat('en-US', {
  signDisplay: 'exceptZero',
  notation: 'compact',
  maximumFractionDigits: 1
})

function RecordPanel({
  rows,
  season
}: {
  rows: WarMatch[]
  season: string | null
}) {
  const stats = calculateWarStats(rows)
  const recent = rows.slice(0, 5)
  const max = Math.max(
    1,
    ...recent.map((row) => Math.abs(scoreMargin(row) ?? 0))
  )
  const total = rows.length
  const streak = stats.current_streak
    ? stats.current_streak + (stats.streak_type === 'win' ? ' won' : ' lost')
    : '—'
  return (
    <Panel
      as="section"
      title={
        <span className="flex flex-wrap items-center justify-between gap-1">
          Guild record
          <span className="text-xs font-medium text-secondary-wh40k">
            All war seasons
          </span>
        </span>
      }
      headingLevel={2}
    >
      {total === 0 ? (
        <p className="text-sm text-secondary-wh40k">
          Your record will appear after a match with a known opponent ends.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat
              label="Win rate"
              value={
                stats.win_rate === null ? '—' : Math.round(stats.win_rate) + '%'
              }
              size="lg"
            />
            <Stat label="Streak" value={streak} size="lg" />
            <Stat
              label="Avg. margin"
              value={
                stats.avg_score_differential === null
                  ? '—'
                  : signed.format(stats.avg_score_differential)
              }
              size="lg"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap justify-between gap-1 text-xs font-medium tabular-nums">
              <span>
                {stats.wars_won} {stats.wars_won === 1 ? 'win' : 'wins'} ·{' '}
                {stats.wars_lost} {stats.wars_lost === 1 ? 'loss' : 'losses'} ·{' '}
                {stats.wars_drawn} {stats.wars_drawn === 1 ? 'draw' : 'draws'}
              </span>
              <span className="text-secondary-wh40k">
                {total} {total === 1 ? 'report' : 'reports'}
              </span>
            </div>
            {stats.decided > 0 && (
              <div
                aria-hidden="true"
                className="flex h-2 overflow-hidden rounded-full"
              >
                <span
                  style={{ flexGrow: stats.wars_won }}
                  className="bg-(--success)"
                />
                <span
                  style={{ flexGrow: stats.wars_lost }}
                  className="bg-(--danger)"
                />
                <span
                  style={{ flexGrow: stats.wars_drawn }}
                  className="bg-(--text-secondary)"
                />
              </div>
            )}
            {stats.decided < total && (
              <p className="text-xs text-secondary-wh40k">
                {stats.decided} of {total} {total === 1 ? 'report' : 'reports'}{' '}
                {stats.decided === 1 ? 'has' : 'have'} a result. Only recorded
                results count toward win rate.
              </p>
            )}
            {stats.scored < stats.decided && (
              <p className="text-xs text-secondary-wh40k">
                {stats.scored
                  ? 'Average margin uses ' +
                    stats.scored +
                    (stats.scored === 1 ? ' report' : ' reports') +
                    ' with a result and both scores.'
                  : 'Average margin needs a final result and both scores.'}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap justify-between gap-1 text-xs text-secondary-wh40k">
              <h3 className="font-semibold text-primary-wh40k">
                Recent margins
              </h3>
              <span>Newest first</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {recent.map((row, i) => {
                const margin = scoreMargin(row)
                const outcome = stats.recent_form[i]
                const amount = margin !== null ? compact.format(margin) : '—'
                const text =
                  row.opponent_guild_name +
                  ' · ' +
                  formatUtcDateShort(row.war_end_date) +
                  ' · ' +
                  (row.war_result ?? 'No result') +
                  (margin !== null ? ' · ' + signed.format(margin) : '')
                return (
                  <Link
                    key={row.war_id}
                    href={getHrefWithSeason(
                      '/wars/' + encodeURIComponent(row.war_id),
                      season
                    )}
                    prefetch={false}
                    title={text}
                    className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-(--card-border) bg-(--card-bg) p-1 text-xs tabular-nums hover:border-(--accent) hover:bg-(--hover-bg)"
                  >
                    <span className="font-bold">{outcome}</span>
                    <MarginMeter compact margin={margin} maximum={max} />
                    <span className="font-medium">{amount}</span>
                    <span className="sr-only"> Report for {text}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </Panel>
  )
}

function ReadFailure({
  current,
  retry,
  stale,
  busy
}: {
  current?: boolean
  retry: () => void
  stale: boolean
  busy: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm">
      <p role="alert" className="min-w-0 flex-1 basis-48">
        {current
          ? stale
            ? 'Couldn’t refresh the match. Showing the last known score.'
            : 'Couldn’t load the current match.'
          : stale
            ? 'Couldn’t refresh history. Showing the last available reports.'
            : 'Couldn’t load war history.'}
      </p>
      <Button
        type="button"
        className="min-h-11 text-sm"
        variant="outline"
        disabled={busy}
        onClick={retry}
      >
        {current ? 'Retry current match' : 'Retry history'}
      </Button>
    </div>
  )
}

export default function WarReportsOverview({
  guildCode
}: {
  guildCode: string
}) {
  const { current, history } = useWarReportsData(guildCode)
  const season = useSearchParams().get('season')
  const completed = warHistory(history.data ?? [])
  const loading = current.isFetching || history.isFetching
  const active = current.data ?? []
  const loadingHistory = history.isLoading && !!current.data
  const live = active[0]
  const more = active.slice(1)
  const noData = !current.data && !history.data
  const archive = history.data?.length ?? 0
  const hidden = archive - completed.length
  const empty = active.length === 0 && archive === 0
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="War Reports"
        className="items-center! justify-between [&&>div:first-child]:basis-auto! [&&>div:last-child]:basis-auto!"
        actions={
          <Button
            type="button"
            variant="outline"
            aria-label="Refresh war reports"
            disabled={loading}
            className="min-h-11 min-w-11 gap-1.5 text-sm"
            onClick={() => {
              void current.refetch()
              void history.refetch()
            }}
          >
            <RefreshCw
              aria-hidden="true"
              className={
                'size-4 ' + (loading ? 'motion-safe:animate-spin' : '')
              }
            />
            <span className="hidden sm:inline">
              {loading ? 'Refreshing…' : 'Refresh'}
            </span>
          </Button>
        }
      />
      {current.isError && (
        <ReadFailure
          current
          stale={!!current.data}
          busy={current.isFetching}
          retry={() => void current.refetch()}
        />
      )}
      {history.isError && (
        <ReadFailure
          stale={!!history.data}
          busy={history.isFetching}
          retry={() => void history.refetch()}
        />
      )}
      {noData && loading && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading war reports…
        </p>
      )}
      {!noData && (
        <div
          className={
            'grid items-stretch gap-(--kit-gap) ' +
            (current.data && history.data && !empty
              ? 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]'
              : '')
          }
        >
          {current.data && (
            <WarMatchCard
              match={live}
              latest={history.data?.[0]}
              season={season}
            />
          )}
          {!empty && history.data && (
            <RecordPanel rows={completed} season={season} />
          )}
        </div>
      )}
      {loadingHistory && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading history…
        </p>
      )}
      {history.data && current.isLoading && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading current match…
        </p>
      )}
      {more.length > 0 && (
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">More open reports</h2>
          {more.map((row) => (
            <Link
              key={row.war_id}
              href={getHrefWithSeason(
                '/wars/' + encodeURIComponent(row.war_id),
                season
              )}
              className="flex min-h-11 items-center rounded-lg border border-(--card-border) px-3 text-sm font-medium underline underline-offset-4"
            >
              {knownOpponent(row)
                ? row.opponent_guild_name
                : 'Opponent pending'}{' '}
              · {formatUtcDateShort(row.war_start_date)}
            </Link>
          ))}
        </div>
      )}
      {hidden > 0 && (
        <p className="text-xs text-secondary-wh40k">
          {hidden} archived {hidden === 1 ? 'match has' : 'matches have'} no
          opponent and {hidden === 1 ? 'is' : 'are'} excluded from history and
          the record.
        </p>
      )}
      {history.data && completed.length > 0 && (
        <WarsListClient rows={completed} season={season} />
      )}
    </div>
  )
}
