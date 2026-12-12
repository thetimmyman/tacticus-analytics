'use client'

import { formatNumber } from '@/app/lib/utils/number-format'
import { useState } from 'react'
import {
  Panel,
  DataTable,
  type DataTableColumn,
  type SortDirection
} from '@tacticus/ui-kit'
import type { GuildTrendsRow as Row } from '@/app/lib/calculations/experimental/guild-trends'
import { measures, measureValue, type Measure } from './guild-measures'

type Key =
  | Measure
  | 'season'
  | 'active_players'
  | 'guild_rank_in_cluster'
  | 'max_hit'
  | 'boss_kills'
const fields: Key[] = [
  'season',
  'total_damage',
  'total_battles',
  'active_players',
  'participation_rate',
  'avg_damage_per_token',
  'reliability_score',
  'vs_cluster_percent',
  'guild_rank_in_cluster',
  'max_hit',
  'boss_kills'
]
const names: Record<Key, string> = {
  ...measures,
  season: 'Season',
  active_players: 'Attackers',
  guild_rank_in_cluster: 'Cluster rank',
  max_hit: 'Best hit',
  boss_kills: 'Kills'
}
function display(row: Row, key: Key) {
  switch (key) {
    case 'season':
      return <strong>S{row.season}</strong>
    case 'active_players':
      return formatNumber(row.active_players)
    case 'guild_rank_in_cluster':
      return row.guild_rank_in_cluster == null
        ? '—'
        : '#' +
            row.guild_rank_in_cluster +
            (row.total_guilds_in_cluster
              ? ' of ' + row.total_guilds_in_cluster
              : '')
    case 'boss_kills':
    case 'max_hit':
      return formatNumber(row[key])
    default:
      return measureValue(key, row[key])
  }
}
export function GuildSeasonTable({
  data,
  hasCluster
}: {
  data: Row[]
  hasCluster: boolean
}) {
  const [sort, setSort] = useState<{ key: Key; direction: SortDirection }>({
    key: 'season',
    direction: 'desc'
  })
  const keys = fields.filter(
    (k) =>
      hasCluster ||
      (k !== 'guild_rank_in_cluster' && k !== 'vs_cluster_percent')
  )
  const columns: DataTableColumn<Row, Key>[] = keys.map((key) => ({
    key,
    header: names[key],
    align: key === 'season' ? 'left' : 'right',
    className: 'text-sm whitespace-nowrap tabular-nums',
    sortValue: (row) =>
      row[key] == null
        ? sort.direction === 'desc'
          ? -Infinity
          : Infinity
        : Number(row[key]),
    render: (row) => display(row, key)
  }))
  return (
    <Panel
      headingLevel={2}
      title="Season history"
      meta={data.length + ' recorded · Newest season may be incomplete'}
      flush
    >
      <DataTable
        stickyFirstColumn
        className="p-2 lg:p-0"
        rows={data}
        columns={columns}
        sort={sort}
        onSortChange={setSort}
        rowKey={(r) => r.season}
        density="compact"
        mobileCard={(row) => (
          <div className="min-w-0 tabular-nums">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <strong className="text-base">Season {row.season}</strong>
              <span className="text-sm">
                <strong>{display(row, 'total_damage')}</strong> damage
              </span>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5">
              {keys.slice(2).map((key) => (
                <div key={key}>
                  <dt className="text-xs text-secondary-wh40k">{names[key]}</dt>
                  <dd className="text-sm font-semibold">{display(row, key)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      />
      <details className="border-t border-(--card-border) px-(--kit-pad) text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          How seasons are compared
        </summary>
        <div className="space-y-2 pb-4 leading-relaxed text-secondary-wh40k">
          <p>
            Tokens and attackers cover all battles. Participation compares
            attackers with the current guild size, up to 100%.
          </p>
          <p>
            Damage, best hit and kills use positive hits on Legendary and Mythic
            main bosses, excluding partial-health finishes. Damage per token
            divides that damage by qualifying hits. Seasons without qualifying
            hits are omitted.
          </p>
          <p>
            Reliability measures how consistent the guild’s average damage was
            across at least two bosses. A score of 100 means the averages were
            identical.
          </p>
          {hasCluster && (
            <p>
              Vs cluster compares average hits on matching bosses, weighted by
              battles. Cluster rank uses all damage, across every rarity.
            </p>
          )}
        </div>
      </details>
    </Panel>
  )
}
