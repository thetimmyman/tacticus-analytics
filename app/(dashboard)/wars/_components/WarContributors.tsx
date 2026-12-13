'use client'

import { useState } from 'react'
import { DataTable, Panel, type DataTableColumn } from '@tacticus/ui-kit'
import { MetricSearch, useMetricSearch } from './MetricSearch'
import { number, rate } from './metric-values'
import {
  MIN_ATTEMPTS_FOR_WIN_RATE,
  type WarSummary
} from './war-analytics-summary-model'
import type { PlayerAgg } from './war-analytics-types'

export function WarContributors({
  players,
  summary
}: {
  players: PlayerAgg[]
  summary: WarSummary
}) {
  const { labelFor, found, query, search } = useMetricSearch(
    players,
    (p) => p.player
  )
  const [selected, select] = useState<string | null>(null)
  const leaders = [
    {
      name: 'Top score',
      people: summary.topScorers,
      read: (row: PlayerAgg) => number(row.score)
    },
    {
      name: 'Most attacks',
      people: summary.mostActive,
      read: (row: PlayerAgg) => number(row.attempts)
    },
    {
      name: 'Best win rate',
      people: summary.bestWinRates,
      read: (row: PlayerAgg) => rate(row.winRate)
    }
  ]
  const chosen = leaders.find((l) => l.name === selected)
  const rows = chosen
    ? found.filter((row) => chosen.people.includes(row))
    : found
  const columns: DataTableColumn<PlayerAgg>[] = [
    {
      key: 'player',
      header: 'Player',
      rowHeader: true,
      sortValue: (p) => labelFor(p.player),
      render: (p) => (
        <span className="font-semibold text-primary-wh40k wrap-anywhere">
          {labelFor(p.player)}
        </span>
      )
    },
    {
      key: 'score',
      header: 'Points',
      align: 'right',
      sortValue: (p) => p.score ?? -1,
      render: (p) => (
        <span className="font-semibold tabular-nums text-primary-wh40k">
          {number(p.score)}
        </span>
      )
    },
    {
      key: 'wars',
      header: 'Wars',
      align: 'right',
      sortValue: (p) => p.wars,
      render: (p) => p.wars
    },
    {
      key: 'attacks',
      header: 'Attacks',
      align: 'right',
      sortValue: (p) => p.attempts,
      render: (p) => number(p.attempts)
    },
    {
      key: 'winRate',
      header: 'Win rate',
      align: 'right',
      sortValue: (p) => p.winRate,
      render: (p) => rate(p.winRate)
    },
    {
      key: 'average',
      header: 'Avg points',
      align: 'right',
      sortValue: (p) => p.avgScore ?? -1,
      render: (p) => number(p.avgScore)
    },
    {
      key: 'recorded',
      header: 'With scores',
      align: 'right',
      sortValue: (p) => p.scored,
      render: (p) => number(p.scored) + '/' + number(p.attempts)
    }
  ]
  return (
    <Panel
      title="Player scores"
      headingLevel={2}
      meta="Points earned on attacks. Averages use recorded scores only."
    >
      {players.length === 0 ? (
        <p className="text-sm text-secondary-wh40k">
          No player attacks in these wars.
        </p>
      ) : (
        <div className="space-y-3 text-primary-wh40k">
          <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
            {leaders.map(({ name, people, read }) => {
              const leader = people[0]
              return (
                <button
                  type="button"
                  key={name}
                  aria-pressed={selected === name}
                  disabled={!leader}
                  onClick={() => {
                    select(name === selected ? null : name)
                    search('')
                  }}
                  className="flex min-h-11 min-w-0 flex-col items-start rounded-lg border border-(--card-border) p-2 text-left text-xs enabled:hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-(--hover-bg) sm:p-3"
                >
                  <span className="flex-1 text-secondary-wh40k">{name}</span>
                  <strong className="max-w-full text-base tabular-nums wrap-anywhere sm:text-xl">
                    {leader ? read(leader) : '—'}
                  </strong>
                  <span className="max-w-full font-medium wrap-anywhere sm:text-sm">
                    {leader
                      ? people.length > 1
                        ? people.length + ' tied'
                        : labelFor(leader.player)
                      : 'No qualifier'}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="text-xs text-secondary-wh40k">
            Select a highlight to see its leaders. Best win rate requires{' '}
            {MIN_ATTEMPTS_FOR_WIN_RATE} attacks.
          </p>
          <MetricSearch
            query={query}
            search={search}
            shown={rows.length}
            total={players.length}
            reset={selected ? () => select(null) : undefined}
          />
          {rows.length > 0 && (
            <DataTable
              aria-label="Player scores"
              stickyFirstColumn
              density="compact"
              columns={columns}
              rows={rows}
              rowKey={(p) => p.playerId}
              defaultSort={{ key: 'score', direction: 'desc' }}
              mobileCard="auto"
            />
          )}
        </div>
      )}
    </Panel>
  )
}
