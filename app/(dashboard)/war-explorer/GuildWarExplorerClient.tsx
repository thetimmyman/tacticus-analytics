'use client'

import { useRef } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search
} from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Tabs } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import {
  ReleaseStageBadge,
  type ReleaseStage
} from '@/app/components/release/ReleaseStageBadge'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { formatGuildCodeFallback } from '@/app/lib/format/guild'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { ExplorerResults, matchLabel } from './ExplorerResults'
import {
  explorerTabs,
  isValidWarExplorerTab,
  pageSize,
  type WarExplorerTab
} from './explorer-model'
import { useGuildWarExplorerData } from './useGuildWarExplorerData'

const num = new Intl.NumberFormat('en-US')
const control =
  'min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm font-medium text-primary-wh40k'

function Pager({
  page,
  total,
  go,
  label
}: {
  page: number
  total: number
  go: (page: number) => void
  label: string
}) {
  const last = Math.ceil(total / pageSize) - 1
  if (last <= 0 || page > last) return null
  const button =
    'inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-40'
  return (
    <nav
      className="flex flex-wrap items-center justify-center gap-0.5 text-sm tabular-nums"
      aria-label={label}
    >
      <button
        type="button"
        aria-label="First page"
        disabled={!page}
        onClick={() => go(0)}
        className={button}
      >
        <ChevronsLeft className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Previous page"
        disabled={!page}
        onClick={() => go(page - 1)}
        className={button}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
      <span className="px-1 font-semibold text-primary-wh40k">
        <span className="sr-only">Page </span>
        {num.format(page + 1)} / {num.format(last + 1)}
      </span>
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= last}
        onClick={() => go(page + 1)}
        className={button}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Last page"
        disabled={page >= last}
        onClick={() => go(last)}
        className={button}
      >
        <ChevronsRight className="size-5" aria-hidden="true" />
      </button>
    </nav>
  )
}

function Retry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k">
      <span role="alert">{message}</span>
      <Button variant="outline" className="min-h-11" onClick={retry}>
        Retry
      </Button>
    </div>
  )
}

const notes = {
  matches: 'Scores show your guild first. Start times are local.',
  activity: 'Results and points belong to the attacker. Times are local.',
  zones:
    'Points come from scored attacks on each side. A dash means no score was recorded.'
}
const subjects = { matches: 'matches', activity: 'attacks', zones: 'zones' }
export default function GuildWarExplorerClient({
  guildCode,
  releaseStage
}: {
  guildCode: string | null | undefined
  releaseStage?: ReleaseStage | null
}) {
  const mounted = useHasMounted()
  const {
    selection,
    text,
    type,
    editing,
    change,
    switchTab,
    result,
    query,
    matches,
    season
  } = useGuildWarExplorerData(guildCode)
  const { tab, page, sort, filter, war } = selection
  const active = explorerTabs.find((t) => t.id === tab) ?? explorerTabs[0]
  const count = [text.trim(), filter, sort, war].filter(Boolean).length
  const reset = () => change({ q: '', filter: '', sort: '', war: '' })
  const results = useRef<HTMLDivElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const go = (target: number) => {
    change({ page: target })
    results.current?.focus({ preventScroll: true })
    results.current?.scrollIntoView({ block: 'start' })
  }
  const open = (target: WarExplorerTab, id: string) => {
    switchTab(target, id)
    tools.current?.focus({ preventScroll: true })
    tools.current?.scrollIntoView({ block: 'start' })
  }
  const total = result?.count ?? 0
  const out = page > 0 && result?.rows.length === 0
  const first = page * pageSize + 1
  const last = page * pageSize + (result?.rows.length ?? 0)
  const range =
    first === last
      ? num.format(first)
      : num.format(first) + '–' + num.format(last)
  const summary = editing
    ? 'Updating search…'
    : query.isPending
      ? 'Loading ' + subjects[tab] + '…'
      : !result
        ? 'Results unavailable'
        : out
          ? 'Page unavailable'
          : total === 1
            ? { matches: '1 match', activity: '1 attack', zones: '1 zone' }[tab]
            : (total > 0 ? range + ' of ' : '') +
              num.format(total) +
              ' ' +
              subjects[tab]
  const pager = (label: string) => (
    <Pager page={page} total={total} go={go} label={label} />
  )
  const body = (
    <div className="min-w-0 space-y-2">
      <FilterBar
        inlineSearch
        search={
          <div className="flex min-w-0 flex-[2_1_17rem] items-center gap-1">
            <label className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
              />
              <Input
                type="search"
                aria-label={active.search}
                value={text}
                onChange={(event) => type(event.target.value)}
                placeholder={active.search}
                className="min-h-11 w-full pl-10 text-base sm:text-sm"
              />
            </label>
            {count > 0 && (
              <Button
                variant="ghost"
                className="min-h-11"
                size="sm"
                onClick={reset}
              >
                Reset
              </Button>
            )}
          </div>
        }
        primaryFilters={
          <>
            {tab !== 'matches' && (
              <select
                className={control + ' flex-[2_1_14rem]'}
                value={war}
                aria-label="Match"
                onChange={(event) => change({ war: event.target.value })}
              >
                <option value="">All matches</option>
                {war && !matches.data?.some((row) => row.war_id === war) && (
                  <option value={war}>
                    {matches.isPending
                      ? 'Loading selected match…'
                      : 'Selected match unavailable'}
                  </option>
                )}
                {matches.data?.map((row) => (
                  <option key={row.id} value={row.war_id}>
                    {matchLabel(row, mounted)}
                  </option>
                ))}
              </select>
            )}
            <select
              className={control + ' flex-[1_1_8.5rem]'}
              aria-label={active.filter}
              value={filter}
              onChange={(event) => change({ filter: event.target.value })}
            >
              {active.choices.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              className={control + ' flex-[1_1_9rem]'}
              aria-label="Order"
              value={sort}
              onChange={(event) => change({ sort: event.target.value })}
            >
              {active.orders.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </>
        }
      />
      {tab !== 'matches' && matches.isError && (
        <Retry
          message="Match names could not be loaded."
          retry={() => void matches.refetch()}
        />
      )}
      <div
        ref={results}
        tabIndex={-1}
        className="flex scroll-mt-28 flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg"
      >
        <div>
          <div
            role="status"
            className="text-sm font-semibold text-primary-wh40k tabular-nums"
          >
            {summary}
          </div>
          <div className="text-xs text-secondary-wh40k">{notes[tab]}</div>
        </div>
        {pager('Result pages')}
      </div>
      {query.isError && (
        <Retry
          message={
            'Could not ' +
            (result ? 'refresh ' : 'load ') +
            subjects[tab] +
            '.' +
            (result ? ' Showing the last available results.' : '')
          }
          retry={() => void query.refetch()}
        />
      )}
      {out ? (
        <EmptyState title="That page is no longer available">
          <Button variant="outline" className="min-h-11" onClick={() => go(0)}>
            Go to first page
          </Button>
        </EmptyState>
      ) : result && !result.rows.length ? (
        <EmptyState
          icon={Search}
          title={
            count
              ? 'No matching ' + subjects[tab]
              : 'No ' + subjects[tab] + ' yet'
          }
        >
          {count ? (
            <Button variant="outline" className="min-h-11" onClick={reset}>
              Clear filters
            </Button>
          ) : (
            'Reports appear when your guild syncs war data.'
          )}
        </EmptyState>
      ) : (
        result && (
          <>
            <ExplorerResults
              data={result}
              season={season}
              mounted={mounted}
              matches={matches.data ?? []}
              open={open}
            />
            {pager('More results')}
          </>
        )
      )}
    </div>
  )
  const guild = formatGuildCodeFallback(guildCode)
  return (
    <div className="min-w-0">
      <div className="flex items-start gap-2">
        <Link
          className="inline-flex min-h-11 min-w-11 shrink-0 sm:order-last items-center justify-center gap-1 rounded-lg border border-(--card-border) px-1 sm:px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
          href={getHrefWithSeason('/wars', season)}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span className="max-sm:sr-only">War Reports</span>
        </Link>{' '}
        <PageHeader
          className="min-w-0 flex-1"
          title="Guild War Explorer"
          kicker={
            guild === 'Guild'
              ? 'Your guild · All war seasons'
              : guild + ' · All war seasons'
          }
          meta={releaseStage && <ReleaseStageBadge stage={releaseStage} />}
        />
      </div>
      <div
        ref={tools}
        tabIndex={-1}
        className="min-w-0 scroll-mt-28 rounded-lg"
      >
        {guildCode ? (
          <Tabs
            value={tab}
            compact
            mobileColumns={3}
            onChange={(id) => {
              if (isValidWarExplorerTab(id)) switchTab(id)
            }}
            tabs={explorerTabs.map(({ id, label }) => ({
              id,
              label,
              content: body
            }))}
          />
        ) : (
          <EmptyState title="No guild selected">
            Join a guild to explore its reports.
          </EmptyState>
        )}
      </div>
    </div>
  )
}
