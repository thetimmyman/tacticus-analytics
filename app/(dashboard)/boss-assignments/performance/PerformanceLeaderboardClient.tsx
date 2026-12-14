'use client'
import { useMemo, useState, useRef, useTransition, useId } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X, ChevronRight, CircleHelp } from 'lucide-react'
import {
  DataTable,
  EmptyState,
  Panel,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { ScoreTrack } from '@/app/components/performance/ScoreTrack'
import type { TokenPerformanceData } from '@/app/lib/boss-assignments/token-performance-types'
import { AssignmentResultDialog } from './AssignmentResultDialog'
import {
  prepareResults,
  resultsFor,
  scoreText,
  type SortKey,
  type ResultsSort,
  type Result
} from './results'

interface PerformanceLeaderboardClientProps {
  tokenPerformance: TokenPerformanceData | null
  latestSeason: string
  selectedSeason: string
  guildCode: string
}

function ReportHeader({ season, period }: { season: string; period: string }) {
  const [expanded, show] = useState(false)
  const help = useId()
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div>
          <h2 className="text-base font-bold">Token results</h2>
          <p className="text-xs text-secondary-wh40k">
            S{season} · {period} · Main bosses
          </p>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={help}
          onClick={() => show(!expanded)}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium hover:bg-(--hover-bg)"
        >
          <CircleHelp aria-hidden className="size-4" />
          Scoring
        </button>
      </div>
      <div
        hidden={!expanded}
        id={help}
        className="space-y-2 rounded-lg border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-secondary-wh40k"
      >
        <h3 className="font-semibold text-primary-wh40k">How scores work</h3>
        <p>
          These results cover current guild members on Legendary and Mythic main
          bosses. Primes are excluded.
        </p>
        <p>
          For each boss, divide damage dealt by expected damage. Each token is
          expected to deal the boss’s HP divided by the guild token target. The
          target comes from officer settings or recorded battles.
        </p>
        <p>
          A player’s score is the average of those ratios, weighted by tokens
          spent on each scored boss. Unscored bosses still count toward use. The
          mark on each bar shows 1.00.
        </p>
        <p>
          Guild figures include everyone with a score, even when filtering. Met
          target is the share scoring at least 1.00. Rankings use unrounded
          scores.
        </p>
      </div>
    </div>
  )
}
function Summary({
  results,
  band,
  filter
}: {
  results: ReturnType<typeof prepareResults>
  band: string
  filter: (key: string) => void
}) {
  const { summary, scored, roster } = results
  const met = roster.filter(
    (r) => r.weightedScore != null && r.weightedScore >= 1
  ).length
  const items = [
    ['Scored', scored + ' of ' + summary.playerCount],
    ['Mean', scoreText(summary.mean)],
    ['Median', scoreText(summary.median)],
    [
      '≥ 1.00',
      summary.pctAtOrAbove == null ? '—' : summary.pctAtOrAbove.toFixed(0) + '%'
    ]
  ]
  const groups = [
    { key: 'met', label: 'Met target', color: 'bg-emerald-500', n: met },
    { key: 'below', label: 'Below', color: 'bg-amber-500', n: scored - met },
    {
      key: 'missing',
      label: 'Unscored',
      color: 'bg-(--text-secondary)',
      n: summary.playerCount - scored
    }
  ]
  return (
    <Panel flush>
      <dl className="grid grid-cols-4 divide-x divide-(--card-border) py-(--kit-pad) text-center tabular-nums">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0 px-0.5">
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {label}
            </dt>
            <dd className="mt-0.5 font-mono text-base font-bold wrap-anywhere sm:text-xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div
        className="mx-(--kit-pad) flex h-1.5 gap-px overflow-hidden rounded-sm"
        aria-hidden
      >
        {groups.map(
          ({ key, color, n }) =>
            n > 0 && <span key={key} className={color} style={{ flex: n }} />
        )}
      </div>
      <div
        role="group"
        aria-label="Filter by score"
        className="grid grid-cols-3 gap-0.5 bg-(--surface-well) p-1 sm:gap-1"
      >
        {groups.map(({ key, label, color, n }) => (
          <button
            type="button"
            key={key}
            aria-pressed={band === key}
            onClick={() => filter(band === key ? 'all' : key)}
            className="no-transition flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-x-1 rounded-lg border border-transparent px-0.5 text-xs font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] sm:gap-x-1.5 sm:text-sm"
          >
            <span aria-hidden className={'size-2 rounded-sm ' + color} />
            <span>{label}</span>
            <strong className="tabular-nums">{n}</strong>
          </button>
        ))}
      </div>
    </Panel>
  )
}

function ResultsList({
  data,
  guildCode,
  season
}: {
  data: TokenPerformanceData
  guildCode: string
  season: string
}) {
  const { labelFor } = useMemberLabels()
  const searchBox = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  const [band, filter] = useState('all')
  const [sort, changeSort] = useState<ResultsSort>({
    key: 'score',
    direction: 'desc'
  })
  const [selected, open] = useState<string | null>(null)
  const results = useMemo(
    () => prepareResults(data, labelFor),
    [data, labelFor]
  )
  const rows = resultsFor(results.roster, query, band, sort)
  const active = results.roster.find((row) => row.id === selected)
  const clear = () => {
    search('')
    filter('all')
    searchBox.current?.focus()
  }
  const identity = (r: Result) => (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-6 text-xs font-medium text-secondary-wh40k tabular-nums">
        {r.rank == null ? '—' : '#' + r.rank}
      </span>
      <span className="min-w-0 text-left text-sm font-semibold text-primary-wh40k wrap-anywhere">
        {r.label}
      </span>
    </span>
  )
  const score = (r: Result) => (
    <strong
      className={
        r.weightedScore == null
          ? 'text-xs font-medium text-secondary-wh40k'
          : 'text-base text-primary-wh40k tabular-nums'
      }
    >
      {r.weightedScore == null ? 'Unscored' : scoreText(r.weightedScore)}
    </strong>
  )
  const track = (r: Result) => (
    <ScoreTrack value={r.weightedScore} target limit={results.limit} />
  )
  const columns: DataTableColumn<Result, SortKey>[] = [
    {
      key: 'name',
      header: 'Player',
      render: (r) => (
        <button
          type="button"
          aria-haspopup="dialog"
          className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 hover:underline focus-visible:-outline-offset-2"
          onClick={() => open(r.id)}
        >
          {identity(r)} <ChevronRight aria-hidden className="size-4 shrink-0" />
        </button>
      )
    },
    {
      key: 'bosses',
      header: 'Bosses',
      align: 'right',
      render: (r) => (
        <span>
          {r.scoredBossCount} of {r.bossCount}{' '}
          <span className="text-xs text-secondary-wh40k">scored</span>
        </span>
      )
    },
    {
      key: 'tokens',
      header: 'Tokens',
      align: 'right',
      render: (r) => r.tokensSpent
    },
    {
      key: 'score',
      header: 'Score',
      headerTitle: 'A score of 1.00 meets the guild target',
      align: 'right',
      className: 'w-[38%]',
      render: (r) => (
        <span className="flex items-center justify-end gap-3">
          {track(r)}
          <span className="w-17 shrink-0">{score(r)}</span>
        </span>
      )
    }
  ]
  return (
    <>
      <Summary results={results} band={band} filter={filter} />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-3.5 left-2.5 size-4 text-secondary-wh40k"
          />
          <input
            type="search"
            ref={searchBox}
            aria-label="Find a player"
            placeholder="Find a player"
            value={query}
            onChange={(e) => search(e.target.value)}
            className="input-wh40k min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) py-2 pr-2 pl-8 text-sm text-primary-wh40k placeholder:text-secondary-wh40k"
          />
        </div>
        {(query || band !== 'all') && (
          <button
            type="button"
            aria-label="Clear search and filters"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-sm hover:bg-(--hover-bg)"
            onClick={clear}
          >
            <X aria-hidden className="size-4" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        )}
        <span
          className="text-xs text-secondary-wh40k tabular-nums"
          role="status"
        >
          {rows.length} of {results.roster.length} players
        </span>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="No matching players"
          action={
            <button
              className="min-h-11 px-3 text-sm font-semibold underline"
              type="button"
              onClick={clear}
            >
              Show all players
            </button>
          }
        >
          Try another name or score range.
        </EmptyState>
      ) : (
        <DataTable<Result, SortKey>
          className="min-w-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)"
          density="compact"
          columns={columns}
          rows={rows}
          onRowClick={(r) => open(r.id)}
          rowKey={(r) => r.id}
          sort={sort}
          externallySorted
          onSortChange={(next) =>
            changeSort(
              next.key === 'name' && sort.key !== 'name'
                ? { ...next, direction: 'asc' }
                : next
            )
          }
          mobileCard={(r) => (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => open(r.id)}
              className="block w-full min-w-0 rounded-sm text-left"
            >
              <span className="flex items-center justify-between gap-2">
                {identity(r)}
                <span className="flex shrink-0 items-center gap-1">
                  {score(r)}
                  <ChevronRight
                    aria-hidden
                    className="size-4 text-secondary-wh40k"
                  />
                </span>
              </span>
              <span className="mt-1 flex items-center gap-3">
                <span className="shrink-0 text-xs text-secondary-wh40k tabular-nums">
                  {r.tokensSpent} {r.tokensSpent === 1 ? 'token' : 'tokens'} ·{' '}
                  {r.bossCount === 0
                    ? 'No bosses'
                    : r.scoredBossCount + '/' + r.bossCount + ' scored'}
                </span>
                {track(r)}
              </span>
            </button>
          )}
        />
      )}
      {active && (
        <AssignmentResultDialog
          player={active}
          entries={data[active.id] ?? {}}
          guildCode={guildCode}
          season={season}
          limit={results.limit}
          onClose={() => open(null)}
        />
      )}
    </>
  )
}
export default function PerformanceLeaderboardClient({
  tokenPerformance,
  latestSeason,
  selectedSeason,
  guildCode
}: PerformanceLeaderboardClientProps) {
  const router = useRouter()
  const [retrying, start] = useTransition()
  const period =
    selectedSeason === latestSeason
      ? 'Live'
      : Number(selectedSeason) > Number(latestSeason)
        ? 'Upcoming'
        : 'Past season'
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <ReportHeader period={period} season={selectedSeason} />
      {tokenPerformance == null ? (
        <EmptyState
          title="Results unavailable"
          action={
            <button
              className="min-h-11 px-4 text-sm font-semibold underline"
              type="button"
              disabled={retrying}
              onClick={() => start(() => router.refresh())}
            >
              {retrying ? 'Retrying…' : 'Retry'}
            </button>
          }
        >
          Couldn’t load all the data for season {selectedSeason}. Try again to
          see the full ranking.
        </EmptyState>
      ) : Object.keys(tokenPerformance).length === 0 ? (
        <EmptyState title={'No results for season ' + selectedSeason}>
          Results appear after current guild members fight a Legendary or Mythic
          main boss. Choose another season to review earlier scores.
        </EmptyState>
      ) : (
        <ResultsList
          data={tokenPerformance}
          guildCode={guildCode}
          season={selectedSeason}
        />
      )}
    </div>
  )
}
