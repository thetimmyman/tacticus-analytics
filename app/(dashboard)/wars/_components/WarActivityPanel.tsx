'use client'

import { useState } from 'react'
import {
  Button,
  DataTable,
  Panel,
  Stat,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { Copy } from 'lucide-react'
import { formatUtcDateShort } from '@/app/lib/season-date/date-format'
import { MetricSearch, selectStyle, useMetricSearch } from './MetricSearch'
import { number, rate } from './metric-values'
import type { PlayerActivity, RangeOption } from './war-analytics-types'
import {
  generateParticipationSummary,
  type WarSummary
} from './war-analytics-summary-model'

export function WarActivityPanel({
  playerActivity,
  range,
  warsCount,
  summary: s
}: {
  playerActivity: PlayerActivity[]
  range: RangeOption
  warsCount: number
  summary: WarSummary
}) {
  const { labelFor, query, search, found } = useMetricSearch(
    playerActivity,
    (p) => p.player
  )
  const [filter, set] = useState('all')
  const [copyState, feedback] = useState<
    'ready' | 'pending' | 'copied' | 'manual'
  >('ready')
  const report = generateParticipationSummary(
    playerActivity,
    range,
    warsCount,
    s.avgParticipation,
    labelFor
  )
  const copy = async () => {
    feedback('pending')
    try {
      await navigator.clipboard.writeText(report)
      feedback('copied')
    } catch {
      feedback('manual')
    }
  }
  const rows = found.filter(
    (p) =>
      filter === 'all' ||
      (filter === 'low' &&
        p.participationRate != null &&
        p.participationRate < 50) ||
      (filter === 'missed' && p.warsInactive >= 3) ||
      (filter === 'unknown' && p.participationRate == null)
  )
  const columns: DataTableColumn<PlayerActivity>[] = [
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
      key: 'wars',
      header: 'Played',
      align: 'right',
      sortValue: (p) => p.warsParticipated,
      render: (p) =>
        p.totalWars ? p.warsParticipated + '/' + p.totalWars : '—'
    },
    {
      key: 'rate',
      header: 'Rate',
      align: 'right',
      sortValue: (p) => p.participationRate ?? 101,
      render: (p) => rate(p.participationRate)
    },
    {
      key: 'missed',
      header: 'Missed',
      align: 'right',
      sortValue: (p) => (p.totalWars ? p.warsInactive : -1),
      render: (p) => (p.totalWars ? p.warsInactive : '—')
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
      sortValue: (p) => p.winRate ?? -1,
      render: (p) => rate(p.winRate)
    },
    {
      key: 'score',
      header: 'Points',
      align: 'right',
      sortValue: (p) => p.score ?? -1,
      render: (p) => number(p.score)
    },
    {
      key: 'avgScore',
      header: 'Avg points',
      align: 'right',
      sortValue: (p) => p.avgScore ?? -1,
      render: (p) => number(p.avgScore)
    },
    {
      key: 'last',
      header: 'Last active',
      className: 'whitespace-nowrap',
      align: 'right',
      sortValue: (p) => p.lastActiveWarDate ?? '',
      render: (p) =>
        p.lastActiveWarDate ? formatUtcDateShort(p.lastActiveWarDate) : '—'
    }
  ]
  return (
    <Panel
      title="Participation"
      headingLevel={2}
      meta="Current roster · counted from each player’s first attack in this range."
      actions={
        playerActivity.length > 0 ? (
          <Button
            variant="outline"
            type="button"
            className="min-h-11 gap-2 text-sm"
            onClick={() => void copy()}
            disabled={copyState === 'pending'}
          >
            <Copy className="size-4" aria-hidden="true" />
            Copy roster summary
          </Button>
        ) : null
      }
    >
      {!playerActivity.length ? (
        <p className="text-sm text-secondary-wh40k">
          No current guild members to show.
        </p>
      ) : (
        <div className="space-y-3 text-primary-wh40k">
          {copyState === 'copied' && (
            <p role="status" className="text-sm">
              Copied all {playerActivity.length} members, including anyone
              outside the current filters.
            </p>
          )}
          {copyState === 'manual' && (
            <div className="space-y-2">
              <p role="alert" className="text-sm">
                Couldn’t use the clipboard. Select the full roster summary below
                to copy it.
              </p>
              <textarea
                aria-label="Roster summary"
                readOnly
                value={report}
                onFocus={(e) => e.currentTarget.select()}
                className="min-h-36 w-full rounded-lg border border-(--card-border) bg-(--input-bg) p-2 text-base"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Average rate"
              value={rate(s.avgParticipation)}
              size="lg"
            />
            <Stat
              label="Below 50%"
              value={s.inactivePlayers.length}
              size="lg"
            />
            <Stat label="Missed 3+" value={s.highlyInactive.length} size="lg" />
            <Stat
              label="No attacks"
              value={playerActivity.length - s.tracked}
              size="lg"
            />
          </div>
          <p className="text-xs text-secondary-wh40k">
            Players without attacks have no measured rate. The average covers{' '}
            {s.tracked} of {playerActivity.length} members.
          </p>
          <MetricSearch
            shown={rows.length}
            total={playerActivity.length}
            search={search}
            query={query}
            reset={filter === 'all' ? undefined : () => set('all')}
          >
            <select
              className={selectStyle}
              aria-label="Participation filter"
              value={filter}
              onChange={(e) => set(e.target.value)}
            >
              <option value="all">All members</option>
              <option value="low">Below 50%</option>
              <option value="missed">Missed 3+ wars</option>
              <option value="unknown">No attacks</option>
            </select>
          </MetricSearch>
          {rows.length > 0 && (
            <DataTable
              aria-label="Member participation"
              rowKey={(p) => p.playerId}
              stickyFirstColumn
              density="compact"
              rows={rows}
              columns={columns}
              defaultSort={{ key: 'rate', direction: 'asc' }}
              mobileCard="auto"
            />
          )}
        </div>
      )}
    </Panel>
  )
}
