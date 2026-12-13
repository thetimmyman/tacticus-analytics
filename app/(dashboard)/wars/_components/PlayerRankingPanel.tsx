'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  DataTable,
  Panel,
  Skeleton,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { ChevronDown } from 'lucide-react'
import {
  WAR_RANKING_FORMULA_VERSION,
  WAR_RANKING_MAX_WARS,
  type PlayerRankingResult,
  type PlayerRankingRow,
  type BattleScoreExclusionReason
} from '@/app/lib/war/war-ranking'
import type { RangeOption, WarRow } from './war-analytics-types'
import { MetricSearch, useMetricSearch } from './MetricSearch'
import { number, opponent } from './metric-values'
import { WarReadNotice } from './WarReadNotice'

type RankingResponse = PlayerRankingResult & {
  wars: { war_id: string }[]
  zoneEventPopulation: number
}
const reasons: Record<BattleScoreExclusionReason, string> = {
  'no-result': 'result missing',
  'no-before-hp': 'starting health missing',
  'no-defenders-alive': 'no defenders alive at start'
}
export function PlayerRankingPanel({
  wars,
  guildCode,
  range
}: {
  wars: WarRow[]
  guildCode: string
  range: RangeOption
}) {
  const cache = useQueryClient()
  const selected = wars.slice(0, WAR_RANKING_MAX_WARS)
  const { data, error, isLoading, isFetching, refetch } =
    useQuery<RankingResponse>({
      queryKey: [
        'war-player-ranking',
        guildCode,
        range,
        selected.map((w) => w.war_id)
      ],
      queryFn: async ({ signal }) => {
        const response = await fetch('/api/wars/analytics/player-ranking', {
          signal,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            formulaVersion: WAR_RANKING_FORMULA_VERSION,
            warCount: selected.length,
            warSeason: range.startsWith('season:')
              ? Number(range.slice(7))
              : undefined
          })
        })
        if (!response.ok) throw new Error('Ranking unavailable')
        return response.json()
      },
      staleTime: 60 * 1000,
      enabled: selected.length > 0
    })
  const { labelFor, found, query, search } = useMetricSearch(
    data?.players ?? [],
    (p) => p.playerName
  )
  const ids = new Set(
    data
      ? [
          ...data.wars.map((w) => w.war_id),
          ...data.excludedWars.map((w) => w.warId)
        ]
      : []
  )
  const changed =
    !!data &&
    (selected.length !== ids.size || selected.some((w) => !ids.has(w.war_id)))
  const reload = () => {
    void cache.invalidateQueries({
      queryKey: ['war-analytics', guildCode, range]
    })
    void refetch()
  }
  const columns: DataTableColumn<PlayerRankingRow>[] = [
    {
      key: 'player',
      header: 'Player',
      rowHeader: true,
      sortValue: (p) => labelFor(p.playerName),
      render: (p) => (
        <span className="font-semibold text-primary-wh40k wrap-anywhere">
          {labelFor(p.playerName) || 'Unknown'}
        </span>
      )
    },
    {
      key: 'total',
      header: 'Score',
      align: 'right',
      sortValue: (p) => (p.scored ? p.totalMultiplier : -1),
      render: (p) => (
        <strong className="text-primary-wh40k">
          {p.scored ? p.totalMultiplier.toFixed(2) : '—'}
        </strong>
      )
    },
    {
      key: 'avg',
      header: 'Average',
      align: 'right',
      sortValue: (p) => (p.scored ? p.avgMultiplier : -1),
      render: (p) => (p.scored ? p.avgMultiplier.toFixed(2) : '—')
    },
    {
      key: 'scored',
      header: 'Scored',
      align: 'right',
      sortValue: (p) => p.scored,
      render: (p) => p.scored + '/' + p.battles
    },
    {
      key: 'oneshots',
      header: 'One-shots',
      align: 'right',
      sortValue: (p) => p.oneshots,
      render: (p) => p.oneshots
    },
    {
      key: 'cleanups',
      header: 'Cleanups',
      align: 'right',
      sortValue: (p) => p.cleanups,
      render: (p) => p.cleanups
    },
    {
      key: 'losses',
      header: 'Losses',
      align: 'right',
      sortValue: (p) => p.losses,
      render: (p) => p.losses
    },
    {
      key: 'npc',
      header: 'NPC',
      align: 'right',
      sortValue: (p) => p.npcHits,
      render: (p) => p.npcHits
    },
    {
      key: 'points',
      header: 'Capped pts',
      align: 'right',
      sortValue: (p) => p.normalizedPoints,
      render: (p) => number(p.normalizedPoints)
    }
  ]
  return (
    <Panel
      title="Performance ranking"
      headingLevel={2}
      meta={
        wars.length > selected.length
          ? 'Latest ' +
            selected.length +
            ' of ' +
            wars.length +
            ' wars in range. This ranking covers up to ' +
            WAR_RANKING_MAX_WARS +
            ' wars.'
          : 'All ' +
            selected.length +
            ' selected for review · independent of War Points exclusions.'
      }
    >
      <div className="space-y-3 text-sm text-primary-wh40k">
        {isLoading && (
          <div role="status">
            <span className="sr-only">Calculating rankings…</span>
            <Skeleton className="h-48 rounded-lg" />
          </div>
        )}
        {error && (
          <WarReadNotice
            area="ranking"
            busy={isFetching}
            retry={() => void refetch()}
            stale={!!data && !changed}
          />
        )}
        {changed && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert">
              The match list changed. Refresh before comparing these results.
            </p>
            <Button
              variant="outline"
              type="button"
              className="min-h-11 text-sm"
              disabled={isFetching}
              onClick={reload}
            >
              Refresh matches
            </Button>
          </div>
        )}
        {data && !changed && (
          <>
            <p className="font-semibold tabular-nums">
              {number(data.scoredBattles)} battles scored · {data.wars.length}{' '}
              of {selected.length} wars included
            </p>
            <details className="group rounded-lg border border-(--card-border) px-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold hover:underline">
                How ranking works
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 group-open:rotate-180"
                />
              </summary>
              <div className="space-y-2 border-t border-(--card-border) py-3 text-secondary-wh40k">
                <p>
                  Score adds the values of eligible attacks. Average divides by
                  the battles scored. Capped points break ties and limit the
                  impact of large capture bonuses.
                </p>
                <p>
                  A win against a player starts at 2.50. Add 0.25 per Medicae
                  buff. Subtract 0.25 per defender already down and 0.05 per
                  unit lost. A win against an NPC earns 1.25. A loss earns 1.00.
                </p>
                <p>
                  Formula {data.formulaVersion} ·{' '}
                  {number(data.zoneEventPopulation)} zone events checked
                </p>
              </div>
            </details>
            {data.excludedWars.length > 0 && (
              <div className="rounded-lg border border-(--card-border) p-2">
                <p className="font-medium">
                  Wars excluded for incomplete battle records
                </p>
                <ul className="list-inside list-disc text-secondary-wh40k">
                  {data.excludedWars.map((w) => {
                    const war = selected.find((m) => m.war_id === w.warId)
                    return (
                      <li key={w.warId} className="wrap-anywhere">
                        {war ? opponent(war) : 'Unknown opponent'} ·{' '}
                        {w.reason.startsWith('zone-events-mismatch')
                          ? 'A destroyed zone has no matching capture.'
                          : w.reason}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
            {Object.values(data.excludedBattles).some((n) => n > 0) && (
              <p className="text-xs text-secondary-wh40k">
                Excluded battles ·{' '}
                {(Object.keys(reasons) as BattleScoreExclusionReason[])
                  .filter((key) => data.excludedBattles[key] > 0)
                  .map(
                    (key) =>
                      number(data.excludedBattles[key]) + ' ' + reasons[key]
                  )
                  .join(' · ')}
              </p>
            )}
            {data.players.length ? (
              <>
                <MetricSearch
                  shown={found.length}
                  total={data.players.length}
                  search={search}
                  query={query}
                />
                {found.length > 0 && (
                  <DataTable
                    aria-label="Performance ranking"
                    density="compact"
                    stickyFirstColumn
                    columns={columns}
                    defaultSort={{ key: 'total', direction: 'desc' }}
                    rowKey={(p) => p.playerId}
                    rows={found}
                    mobileCard="auto"
                  />
                )}
              </>
            ) : (
              <p className="text-secondary-wh40k">
                No player battles to rank in these wars.
              </p>
            )}
          </>
        )}
      </div>
    </Panel>
  )
}
