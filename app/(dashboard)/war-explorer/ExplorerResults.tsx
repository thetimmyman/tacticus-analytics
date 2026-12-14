import Link from 'next/link'
import { ArrowRight, Map as MapIcon } from 'lucide-react'
import { Chip, DataTable } from '@tacticus/ui-kit'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { WarZoneIcon } from '../wars/_components/WarZoneIcon'
import type { WarMatch } from '../wars/_components/war-reports-model'
import type { ExplorerPage } from './useGuildWarExplorerData'
import {
  opponent,
  playerLabel,
  resultLabel,
  zoneScores,
  warStamp,
  type WarExplorerTab
} from './explorer-model'

type Row<T extends WarExplorerTab> = Extract<
  ExplorerPage,
  { tab: T }
>['rows'][number]
const number = new Intl.NumberFormat('en-US')
function fmt(value: number | null) {
  return value == null ? '—' : number.format(value)
}
function Moment({ at, mounted }: { at: string | null; mounted: boolean }) {
  const stamp = warStamp(at, mounted)
  if (!stamp || !at) return <>—</>
  return (
    <time
      dateTime={at}
      className="flex flex-wrap items-center gap-x-1 text-xs text-secondary-wh40k tabular-nums lg:flex-col lg:items-start"
    >
      <span>{stamp.date}</span>
      <span>{stamp.time}</span>
    </time>
  )
}
export function matchLabel(row: WarMatch, mounted: boolean) {
  return [
    opponent(row),
    warStamp(row.war_start_date, mounted)?.date,
    row.war_season ? 'S' + row.war_season : ''
  ]
    .filter(Boolean)
    .join(' · ')
}
function result(status: string, value?: string | null) {
  const label = resultLabel(status, value)
  return (
    <Chip
      tone={
        label === 'Win' || label === 'Completed'
          ? 'good'
          : label === 'Loss'
            ? 'bad'
            : label === 'Active' || label === 'In progress'
              ? 'accent'
              : 'neutral'
      }
    >
      {label}
    </Chip>
  )
}
function matchName(row: WarMatch) {
  const context = [
    row.war_season ? 'Season ' + row.war_season : '',
    row.battlefield_level ? 'Level ' + row.battlefield_level : ''
  ].filter(Boolean)
  return (
    <span className="min-w-0 wrap-anywhere text-sm font-semibold text-primary-wh40k">
      {opponent(row)}
      {context.length > 0 && (
        <span className="block text-xs font-normal text-secondary-wh40k">
          {context.join(' · ')}
        </span>
      )}
    </span>
  )
}
function matchScore({ guild_score: us, opponent_score: them }: WarMatch) {
  const ratio =
    us != null && them != null && us + them > 0
      ? (100 * us) / (us + them)
      : null
  return (
    <div className="min-w-36 space-y-1">
      <div className="flex justify-between gap-2 text-sm font-semibold text-primary-wh40k tabular-nums">
        <span>
          <span className="block text-xs font-normal text-secondary-wh40k lg:sr-only">
            Your guild{' '}
          </span>
          {fmt(us)}
        </span>
        <span className="text-right">
          <span className="block text-xs font-normal text-secondary-wh40k lg:sr-only">
            Opponent{' '}
          </span>
          {fmt(them)}
        </span>
      </div>
      {ratio != null && (
        <div
          aria-hidden="true"
          className="relative flex h-1.5 overflow-hidden rounded-full bg-(--warning)"
        >
          <span className="bg-(--accent)" style={{ width: ratio + '%' }} />
          <span className="absolute inset-y-0 left-1/2 w-0.5 bg-(--dropdown-bg-solid)" />
        </div>
      )}
    </div>
  )
}

function attacker(row: Row<'activity'>) {
  const guild = row.attacker_guild_name
  const title =
    guild && !isGuildUuid(guild)
      ? formatGuildDisplayLabel({ display_name: guild })
      : ''
  return (
    <span className="min-w-0 wrap-anywhere text-sm font-semibold text-primary-wh40k">
      {playerLabel(row.player_name)}
      <span className="block text-xs font-normal text-secondary-wh40k">
        {row.is_guild_member ? 'Your guild' : 'Opponent'}
        {title && ' · ' + title}
      </span>
    </span>
  )
}
function defender(row: Row<'activity'>) {
  const zone = row.guild_war_zones
  return (
    <div className="text-sm wrap-anywhere text-primary-wh40k">
      {playerLabel(row.defender_player_name)}
      <span className="block text-xs text-secondary-wh40k">
        {zone &&
          zoneDisplayName(zone.zone_type) + ' · Zone ' + zone.zone_number}
        {row.attempt_debuff == null &&
          (zone ? ' · ' : '') + 'Attempt ' + row.attempt_number}
      </span>
    </div>
  )
}
function zoneName(row: Row<'zones'>) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <WarZoneIcon zoneType={row.zone_type} />
      <span className="min-w-0 wrap-anywhere text-sm font-semibold text-primary-wh40k">
        {zoneDisplayName(row.zone_type)}
        <span className="block text-xs font-normal text-secondary-wh40k">
          Zone {row.zone_number}
        </span>
      </span>
    </div>
  )
}
function assignments(row: Row<'zones'>) {
  const names = row.assigned_players?.map(playerLabel) ?? []
  if (!names.length)
    return <span className="text-secondary-wh40k">No assignments</span>
  if (names.length <= 2)
    return (
      <span className="wrap-anywhere text-primary-wh40k">
        {names.join(' · ')}
      </span>
    )
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return (
    <details>
      <summary className="min-h-11 cursor-pointer rounded-lg py-3 font-medium text-primary-wh40k hover:bg-(--hover-bg)">
        {names.length} assigned players
      </summary>
      <ul className="space-y-1 py-1 text-primary-wh40k">
        {Array.from(counts, ([name, count]) => (
          <li className="wrap-anywhere" key={name}>
            {name}
            {count > 1 ? ' × ' + count : ''}
          </li>
        ))}
      </ul>
    </details>
  )
}
function attacks(row: Row<'zones'>, guild: boolean) {
  const { score, count, recorded } = zoneScores(
    row.guild_war_player_attempts,
    guild
  )
  return (
    <div className="text-sm font-semibold text-primary-wh40k tabular-nums">
      <span className="block text-xs font-normal text-secondary-wh40k lg:hidden">
        {guild ? 'Your attacks' : 'Opponent attacks'}
      </span>
      {fmt(score)}
      <span className="block text-xs font-normal text-secondary-wh40k">
        {count === recorded
          ? count === 1
            ? '1 attack'
            : fmt(count) + ' attacks'
          : fmt(recorded) + ' of ' + fmt(count) + ' scored'}
      </span>
    </div>
  )
}

const action =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 text-sm font-semibold focus-visible:-outline-offset-2 hover:bg-(--hover-bg) text-primary-wh40k'
type Props = {
  data: ExplorerPage
  season: string | null
  matches: WarMatch[]
  mounted: boolean
  open: (tab: WarExplorerTab, war: string) => void
}
export function ExplorerResults({
  data,
  season,
  matches,
  mounted,
  open
}: Props) {
  const reportHref = (war: string, path = '') =>
    getHrefWithSeason('/wars/' + encodeURIComponent(war) + path, season)
  const actions = (row: WarMatch) => (
    <div className="flex flex-wrap gap-1 max-lg:justify-between lg:flex-nowrap">
      <Link
        className={action + ' border border-(--card-border)'}
        prefetch={false}
        href={reportHref(row.war_id)}
        aria-label={'Report for ' + matchLabel(row, mounted)}
      >
        Report
      </Link>
      <button
        type="button"
        className={action}
        aria-label={'Activity for ' + matchLabel(row, mounted)}
        onClick={() => open('activity', row.war_id)}
      >
        Activity
      </button>
      <button
        type="button"
        className={action}
        aria-label={'Zones for ' + matchLabel(row, mounted)}
        onClick={() => open('zones', row.war_id)}
      >
        Zones
      </button>
    </div>
  )
  if (data.tab === 'matches')
    return (
      <DataTable
        aria-label="War results"
        rows={data.rows}
        rowKey={(row) => row.id}
        density="compact"
        columns={[
          {
            key: 'opponent',
            header: 'Opponent',
            rowHeader: true,
            sortable: false,
            render: matchName
          },
          {
            key: 'score',
            header: 'Guild vs opponent',
            sortable: false,
            render: matchScore
          },
          {
            key: 'result',
            header: 'Result',
            sortable: false,
            render: (row) => result(row.war_status, row.war_result)
          },
          {
            key: 'start',
            header: 'Started',
            sortable: false,
            render: (row) => (
              <Moment mounted={mounted} at={row.war_start_date} />
            )
          },
          { key: 'open', header: 'Explore', sortable: false, render: actions }
        ]}
        mobileCard={(row) => (
          <div className="space-y-2 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {matchName(row)}
                <Moment mounted={mounted} at={row.war_start_date} />
              </div>
              {result(row.war_status, row.war_result)}
            </div>
            {matchScore(row)}
            {actions(row)}
          </div>
        )}
      />
    )
  const byWar = new Map(matches.map((row) => [row.war_id, row]))
  const link = (row: { war_id: string }) => {
    const match = byWar.get(row.war_id)
    const stamp = match && warStamp(match.war_start_date, mounted)
    const board = data.tab === 'zones'
    return (
      <Link
        prefetch={false}
        href={reportHref(row.war_id, board ? '/board' : '/recent')}
        className={action + ' max-w-full justify-start text-left'}
      >
        {board && <MapIcon aria-hidden="true" className="size-4 shrink-0" />}
        <span className="min-w-0 wrap-anywhere">
          {match ? opponent(match) : board ? 'War board' : 'Match activity'}
          {match && (
            <span className="block text-xs font-normal text-secondary-wh40k">
              {board ? 'Board' : 'Activity'}
              {stamp && ' · ' + stamp.date}
            </span>
          )}
        </span>
        <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
      </Link>
    )
  }
  if (data.tab === 'activity')
    return (
      <DataTable
        aria-label="Player activity"
        rows={data.rows}
        rowKey={(row) => row.id}
        density="compact"
        columns={[
          {
            key: 'attacker',
            header: 'Attacker',
            rowHeader: true,
            sortable: false,
            render: attacker
          },
          {
            key: 'defender',
            header: 'Defender',
            sortable: false,
            render: defender
          },
          {
            key: 'result',
            header: 'Result',
            sortable: false,
            render: (row) => result(row.attempt_status, row.attempt_result)
          },
          {
            key: 'score',
            header: 'Points',
            sortable: false,
            align: 'right',
            render: (row) => (
              <span className="font-semibold text-primary-wh40k tabular-nums">
                {fmt(row.score_earned)}
              </span>
            )
          },
          {
            key: 'debuff',
            header: 'Debuff',
            sortable: false,
            align: 'right',
            render: (row) => fmt(row.attempt_debuff)
          },
          {
            key: 'time',
            header: 'Time',
            sortable: false,
            render: (row) => (
              <Moment mounted={mounted} at={row.attempt_start_time} />
            )
          },
          { key: 'match', header: 'Match', sortable: false, render: link }
        ]}
        mobileCard={(row) => (
          <div className="space-y-2 text-sm">
            <div className="flex items-start justify-between gap-2">
              {attacker(row)}
              {result(row.attempt_status, row.attempt_result)}
            </div>
            <div className="flex min-w-0 gap-2">
              <span className="text-secondary-wh40k">vs</span>
              {defender(row)}
            </div>
            <div className="flex flex-wrap gap-x-3 tabular-nums">
              <span>
                <strong>{fmt(row.score_earned)}</strong> points
              </span>
              <span>Debuff {fmt(row.attempt_debuff)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-(--card-border) pt-1">
              <Moment mounted={mounted} at={row.attempt_start_time} />
              {link(row)}
            </div>
          </div>
        )}
      />
    )
  return (
    <DataTable
      aria-label="Zone assignments"
      rows={data.rows}
      rowKey={(row) => row.id}
      density="compact"
      columns={[
        {
          key: 'zone',
          header: 'Zone',
          rowHeader: true,
          sortable: false,
          render: zoneName
        },
        {
          key: 'status',
          header: 'Status',
          sortable: false,
          render: (row) => result(row.zone_status)
        },
        {
          key: 'assigned',
          header: 'Assigned players',
          sortable: false,
          render: assignments
        },
        {
          key: 'guild',
          header: 'Your attacks',
          sortable: false,
          align: 'right',
          render: (row) => attacks(row, true)
        },
        {
          key: 'opponent',
          header: 'Opponent attacks',
          sortable: false,
          align: 'right',
          render: (row) => attacks(row, false)
        },
        { key: 'board', header: 'Board', sortable: false, render: link }
      ]}
      mobileCard={(row) => (
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {zoneName(row)}
            {result(row.zone_status)}
          </div>
          {assignments(row)}
          <div className="grid grid-cols-2 gap-2 border-y border-(--card-border) py-2">
            {attacks(row, true)}
            {attacks(row, false)}
          </div>
          {link(row)}
        </div>
      )}
    />
  )
}
