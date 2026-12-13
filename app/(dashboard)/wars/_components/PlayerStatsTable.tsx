'use client'

import { useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Chip, DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { PlayerStats } from '../_types'
import { WarZoneIcon } from './WarZoneIcon'

type SortKey =
  | 'player'
  | 'zone'
  | 'attacks'
  | 'points'
  | 'perfect'
  | 'defended'
  | 'held'
  | 'failed'
  | 'conceded'
type Player = PlayerStats & {
  zone: string
  top: boolean
  perfect: boolean
  unbreached: boolean
}
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const fmt = (n: number) => number.format(n)

function Badges({ player }: { player: Player }) {
  if (!player.top && !player.perfect && !player.unbreached) return null
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {player.top && <Chip tone="accent">Top score</Chip>}
      {player.perfect && <Chip tone="good">Perfect offense</Chip>}
      {player.unbreached && <Chip>Unbreached</Chip>}
    </div>
  )
}

function PlayerName({ player }: { player: Player }) {
  return (
    <div className="min-w-0 text-left font-semibold wrap-anywhere text-primary-wh40k">
      <span>{player.playerName}</span>
      <Badges player={player} />
    </div>
  )
}

function playerCard(p: Player) {
  const a = p.attacks,
    d = p.defenses
  return (
    <div className="min-w-0 space-y-2 text-sm">
      <div className="flex items-start gap-2">
        {p.assignedZoneType && <WarZoneIcon zoneType={p.assignedZoneType} />}
        <div className="min-w-0 flex-1">
          <span className="font-semibold wrap-anywhere">{p.playerName}</span>
          <p className="text-xs wrap-anywhere text-secondary-wh40k">
            {p.zone || 'Zone unavailable'}
          </p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-base font-bold">{fmt(a.points)}</p>
          <p className="text-xs text-secondary-wh40k">Official points</p>
        </div>
      </div>
      <Badges player={p} />
      <dl className="grid grid-cols-2 gap-3 border-t border-(--card-border) pt-2 tabular-nums">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-secondary-wh40k">Attacks</dt>
          <dd>
            <span className="font-semibold">
              {a.total > 0
                ? fmt(a.wins) + ' / ' + fmt(a.total) + ' won'
                : 'None'}
            </span>
            {a.total > 0 && (
              <p className="text-xs text-secondary-wh40k">
                {fmt(a.winRate)}% captured · {fmt(a.perfect)} perfect ·{' '}
                {fmt(a.failed ?? a.losses)} failed
              </p>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-secondary-wh40k">Defense</dt>
          <dd>
            <span className="font-semibold">
              {d.total > 0
                ? fmt(d.holds) + ' / ' + fmt(d.total) + ' held'
                : 'None'}
            </span>
            {d.total > 0 && (
              <p className="text-xs text-secondary-wh40k">
                {fmt(d.holdRate)}% held · {fmt(d.conceded)} conceded
              </p>
            )}
          </dd>
        </div>
      </dl>
    </div>
  )
}

const columns: DataTableColumn<Player, SortKey>[] = [
  {
    key: 'player',
    header: 'Player',
    rowHeader: true,
    sortValue: (p) => p.playerName,
    render: (p) => <PlayerName player={p} />
  },
  {
    key: 'zone',
    header: 'Zone',
    headerTitle: 'Most frequently defended zone or planned assignment',
    sortValue: (p) => p.zone,
    render: (p) =>
      p.assignedZoneType ? (
        <span className="flex min-w-32 items-center gap-2">
          <WarZoneIcon zoneType={p.assignedZoneType} />
          <span className="min-w-0 wrap-anywhere">{p.zone}</span>
        </span>
      ) : (
        <span>
          <span className="sr-only">Zone unavailable</span>
          <span aria-hidden="true">—</span>
        </span>
      )
  },
  {
    key: 'attacks',
    header: 'Attacks',
    align: 'right',
    sortValue: (p) => p.attacks.total,
    render: (p) => (
      <span>
        {fmt(p.attacks.total)}
        {p.attacks.total > 0 && (
          <span className="block text-xs">{fmt(p.attacks.winRate)}% won</span>
        )}
      </span>
    )
  },
  {
    key: 'points',
    header: 'Official Points',
    align: 'right',
    headerTitle: 'Player points from recorded attacks including zone bonuses',
    sortValue: (p) => p.attacks.points,
    render: (p) => (
      <strong className="text-primary-wh40k">{fmt(p.attacks.points)}</strong>
    )
  },
  {
    key: 'perfect',
    header: 'Perfect',
    align: 'right',
    sortValue: (p) => p.attacks.perfect,
    render: (p) => fmt(p.attacks.perfect)
  },
  {
    key: 'defended',
    header: 'Defended',
    align: 'right',
    sortValue: (p) => p.defenses.total,
    render: (p) => fmt(p.defenses.total)
  },
  {
    key: 'held',
    header: 'Held',
    align: 'right',
    sortValue: (p) => p.defenses.holds,
    render: (p) => (
      <span>
        {fmt(p.defenses.holds)}
        {p.defenses.total > 0 && (
          <span className="block text-xs">
            {fmt(p.defenses.holdRate)}% held
          </span>
        )}
      </span>
    )
  },
  {
    key: 'failed',
    header: 'Failed',
    align: 'right',
    sortValue: (p) => p.attacks.failed ?? p.attacks.losses,
    render: (p) => fmt(p.attacks.failed ?? p.attacks.losses)
  },
  {
    key: 'conceded',
    header: 'Conceded',
    align: 'right',
    sortValue: (p) => p.defenses.conceded,
    render: (p) => fmt(p.defenses.conceded)
  }
]

function matches(p: Player, filter: string) {
  switch (filter) {
    case 'leaders':
      return p.top
    case 'perfect':
      return p.perfect
    case 'held':
      return p.unbreached
    case 'defenders':
      return p.defenses.total > 0 && p.attacks.total === 0
    default:
      return true
  }
}
export default function PlayerStatsTable({
  players,
  label = 'Player records'
}: {
  players: PlayerStats[]
  label?: string
}) {
  const [search, update] = useState('')
  const [filter, select] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const query = search.trim().toLowerCase()
  const all = useMemo<Player[]>(() => {
    const high = Math.max(0, ...players.map((p) => p.attacks.points))
    return players
      .map((p) => ({
        ...p,
        playerName:
          p.playerName && p.playerName !== p.playerId
            ? p.playerName
            : 'Unknown player',
        zone: p.assignedZoneType ? zoneDisplayName(p.assignedZoneType) : '',
        top: high > 0 && p.attacks.points === high,
        perfect: p.attacks.total > 0 && p.attacks.perfect === p.attacks.total,
        unbreached:
          p.defenses.total > 0 && p.defenses.holds === p.defenses.total
      }))
      .sort((a, b) => a.playerName.localeCompare(b.playerName, 'en-US'))
  }, [players])
  const rows = all.filter(
    (p) =>
      matches(p, filter) &&
      (!query ||
        p.playerName.toLowerCase().includes(query) ||
        p.zone.toLowerCase().includes(query))
  )
  return (
    <div className="min-w-0 space-y-2">
      <FilterBar
        inlineSearch
        search={
          <label className="relative min-w-0 flex-1 basis-32">
            <Search
              className="pointer-events-none max-[359px]:hidden absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
              aria-hidden="true"
            />
            <span className="sr-only">Find players or zones</span>
            <input
              ref={field}
              type="search"
              value={search}
              onChange={(e) => update(e.target.value)}
              placeholder="Name or zone"
              className="w-full min-w-0 min-h-11 rounded-lg border border-(--card-border) bg-(--input-bg) pl-9 max-[359px]:pl-2 pr-2 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
            />
          </label>
        }
        primaryFilters={
          <select
            aria-label="Filter player records"
            value={filter}
            onChange={(e) => select(e.target.value)}
            className="min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-position:right_4px_center] [background-size:16px_16px]"
          >
            <option value="">All players</option>
            <option value="leaders">Top score</option>
            <option value="perfect">Perfect offense</option>
            <option value="held">Unbreached</option>
            <option value="defenders">Defense only</option>
          </select>
        }
        activeCount={Number(!!search) + Number(!!filter)}
        onReset={() => {
          update('')
          select('')
          field.current?.focus()
        }}
        resultCount={
          rows.length === 0
            ? 'No matching players. Try another name, zone or filter.'
            : query || filter
              ? rows.length +
                ' of ' +
                all.length +
                ' players · Totals include everyone'
              : undefined
        }
      />
      <DataTable
        aria-label={label}
        rows={rows}
        columns={columns}
        rowKey={(p) => p.playerId}
        defaultSort={{ key: 'points', direction: 'desc' }}
        mobileCard={playerCard}
        stickyFirstColumn
        density="compact"
        empty={<></>}
      />
    </div>
  )
}
