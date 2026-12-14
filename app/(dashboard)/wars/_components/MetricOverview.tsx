'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowUpRight, Shield, Swords, Users } from 'lucide-react'
import {
  Chip,
  DataTable,
  Panel,
  Stat,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { formatUtcDateShort } from '@/app/lib/season-date/date-format'
import { MarginMeter } from './MarginMeter'
import type { WarSummary } from './war-analytics-summary-model'
import type { WarRow } from './war-analytics-types'
import {
  difference,
  number,
  scoreline,
  rate,
  margin,
  opponent,
  result
} from './metric-values'

function Record({ summary: s }: { summary: WarSummary }) {
  const unknown = s.totalWars - s.decided
  const segments = [
    { n: s.wins, color: 'bg-(--success)' },
    { n: s.losses, color: 'bg-(--danger)' },
    { n: s.draws, color: 'bg-(--accent)' },
    { n: unknown, color: 'bg-(--card-border)' }
  ]
  const metrics = [
    {
      name: 'Attack wins',
      value: s.offenseWinRate,
      base: s.offenseAttempts,
      label: 'attacks',
      Icon: Swords
    },
    {
      name: 'Defense holds',
      value: s.defenseHoldRate,
      base: s.defenseAttempts,
      label: 'defenses',
      Icon: Shield
    },
    {
      name: 'Participation',
      value: s.avgParticipation,
      base: s.tracked,
      label: s.tracked === 1 ? 'member' : 'members',
      Icon: Users
    }
  ]
  return (
    <Panel
      aria-label="Guild record"
      className="bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_9%,transparent)] to-transparent"
    >
      <div className="grid gap-3 md:grid-cols-2 md:items-center md:gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="font-semibold">
              {s.totalWars} completed {s.totalWars === 1 ? 'war' : 'wars'}
            </h2>
            <span className="text-sm text-secondary-wh40k">
              {s.decided ? rate(s.winRate) + ' won' : 'No known results'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 text-xl font-bold tabular-nums sm:text-2xl">
            <span>
              {s.wins}{' '}
              <small className="text-sm font-medium text-secondary-wh40k">
                {s.wins === 1 ? 'win' : 'wins'}
              </small>
            </span>
            <span>
              {s.losses}{' '}
              <small className="text-sm font-medium text-secondary-wh40k">
                {s.losses === 1 ? 'loss' : 'losses'}
              </small>
            </span>
            <span>
              {s.draws}{' '}
              <small className="text-sm font-medium text-secondary-wh40k">
                {s.draws === 1 ? 'draw' : 'draws'}
              </small>
            </span>
            {unknown > 0 && (
              <span>
                {unknown}{' '}
                <small className="text-sm font-medium text-secondary-wh40k">
                  unknown
                </small>
              </span>
            )}
          </div>
          <div
            className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full"
            aria-hidden="true"
          >
            {segments
              .filter((b) => b.n)
              .map((b) => (
                <span
                  key={b.color}
                  className={b.color}
                  style={{ flexGrow: b.n }}
                />
              ))}
          </div>
          <p className="mt-1.5 text-xs text-secondary-wh40k">
            {s.decided} of {s.totalWars} with a recorded result
          </p>
        </div>
        <div className="grid min-w-0 grid-cols-3 gap-2 border-t border-(--card-border) pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-5">
          <Stat
            size="lg"
            label="Avg margin"
            value={difference(s.avgScoreDiff)}
          />
          <Stat size="lg" label="Guild avg" value={number(s.avgGuildScore)} />
          <Stat
            size="lg"
            label="Rival avg"
            value={number(s.avgOpponentScore)}
          />
          <p className="col-span-full text-xs text-secondary-wh40k">
            {s.scored} {s.scored === 1 ? 'war' : 'wars'} with a result and both
            scores
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-x-2 border-t border-(--card-border) pt-3 sm:gap-x-5">
        {metrics.map(({ name, value, base, label, Icon }) => (
          <div key={name} className="flex min-w-0 flex-col justify-end">
            <p className="flex flex-1 items-start gap-2 text-xs font-medium text-secondary-wh40k sm:text-sm">
              <Icon
                aria-hidden="true"
                className="hidden size-4 shrink-0 sm:inline"
              />
              {name}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
              <strong className="text-base font-bold sm:text-xl">
                {rate(value)}
              </strong>
              <span className="text-xs text-secondary-wh40k">
                {number(base)} {label}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="mt-2 h-1.5 rounded-full bg-(--card-border)"
            >
              <div
                className="h-full rounded-full bg-(--accent)"
                style={{ width: (value ?? 0) + '%' }}
              />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function Outcome({ war }: { war: WarRow }) {
  return (
    <Chip
      tone={
        war.war_result === 'win'
          ? 'good'
          : war.war_result === 'loss'
            ? 'bad'
            : 'neutral'
      }
    >
      {result(war)}
    </Chip>
  )
}

export function MetricOverview({
  summary,
  wars
}: {
  summary: WarSummary
  wars: WarRow[]
}) {
  const season = useSearchParams().get('season')
  const limit = Math.max(1, ...wars.map((w) => Math.abs(margin(w) ?? 0)))
  const rival = (w: WarRow) => (
    <Link
      prefetch={false}
      href={getHrefWithSeason('/wars/' + encodeURIComponent(w.war_id), season)}
      className="inline-flex min-h-11 min-w-11 max-w-full items-center gap-1.5 font-semibold text-primary-wh40k underline decoration-(--text-tertiary) underline-offset-4 hover:decoration-current"
    >
      <span className="min-w-0 wrap-anywhere">{opponent(w)}</span>
      <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  )
  const score = (w: WarRow) => (
    <span className="whitespace-nowrap tabular-nums">{scoreline(w)}</span>
  )
  const columns: DataTableColumn<WarRow>[] = [
    {
      key: 'opponent',
      header: 'Opponent',
      rowHeader: true,
      sortValue: opponent,
      render: rival,
      className: 'min-w-32 max-w-56'
    },
    {
      key: 'result',
      header: 'Result',
      sortValue: result,
      render: (w) => <Outcome war={w} />
    },
    {
      key: 'score',
      header: 'Guild – rival',
      align: 'right',
      sortable: false,
      render: score
    },
    {
      key: 'margin',
      header: 'Margin',
      sortValue: (w) => margin(w) ?? -Infinity,
      align: 'right',
      render: (w) => (
        <span className="inline-flex items-center justify-end gap-2 font-semibold tabular-nums text-primary-wh40k">
          <MarginMeter margin={margin(w)} maximum={limit} />
          {difference(margin(w))}
        </span>
      )
    },
    {
      key: 'season',
      header: 'Season',
      align: 'right',
      sortValue: (w) => w.war_season ?? -1,
      render: (w) => w.war_season ?? '—'
    },
    {
      key: 'ended',
      header: 'Ended · UTC',
      align: 'right',
      className: 'whitespace-nowrap',
      sortValue: (w) => w.war_end_date ?? '',
      render: (w) => formatUtcDateShort(w.war_end_date)
    }
  ]
  return (
    <>
      <Record summary={summary} />
      <Panel
        title="Match reports"
        headingLevel={2}
        meta="Official scores include capture bonuses. Open an opponent to inspect the war."
      >
        <DataTable
          aria-label="Match reports"
          density="compact"
          stickyFirstColumn
          rows={wars}
          rowKey={(w) => w.war_id}
          columns={columns}
          defaultSort={{ key: 'ended', direction: 'desc' }}
          mobileCard={(w) => (
            <div className="space-y-1 text-sm text-primary-wh40k">
              <div className="flex items-center justify-between gap-2">
                {rival(w)}
                <Outcome war={w} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                {score(w)}
                <span className="font-semibold tabular-nums">
                  Margin {difference(margin(w))}
                </span>
              </div>
              <MarginMeter compact margin={margin(w)} maximum={limit} />
              <div className="flex flex-wrap justify-between gap-1 pt-1 text-xs text-secondary-wh40k">
                <span>Season {w.war_season ?? '—'}</span>
                <span>{formatUtcDateShort(w.war_end_date)}</span>
              </div>
            </div>
          )}
        />
      </Panel>
    </>
  )
}
