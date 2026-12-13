'use client'

import { useMemo, useRef, useState } from 'react'
import { Crown, Search } from 'lucide-react'
import {
  DataTable,
  type DataTableColumn,
  Panel,
  SegmentedToggle,
  Skeleton
} from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { useWarBoard, useWarInfo } from '../../_hooks'
import type { PlayerStats, WarInfo } from '../../_types'
import { WarReadNotice } from '../../_components/WarReadNotice'
import { WarBoardTotals } from './WarBoardTotals'
import {
  TOKENS_PER_PLAYER,
  computeTotals,
  rankPlayers,
  resolveOutcome,
  type WarBoardSides
} from './board-utils'

type Side = 'guild' | 'opponent'
type Player = PlayerStats & { rank: number; relativeScore: number; side: Side }
const number = new Intl.NumberFormat('en-US')

const columns: DataTableColumn<
  Player,
  'rank' | 'player' | 'tokens' | 'score'
>[] = [
  {
    key: 'rank',
    header: '#',
    headerTitle: 'Overall rank',
    align: 'center',
    sortable: false,
    className: 'w-9',
    render: (p) => <span className="tabular-nums">{p.rank}</span>
  },
  {
    key: 'player',
    header: 'Player',
    rowHeader: true,
    sortable: false,
    render: (p) => (
      <span className="font-medium wrap-anywhere text-primary-wh40k">
        {p.playerName}
      </span>
    )
  },
  {
    key: 'tokens',
    header: 'Tokens',
    align: 'center',
    sortable: false,
    className: 'w-16',
    render: (p) => (
      <span className="whitespace-nowrap">
        <span className="font-medium text-primary-wh40k">
          {p.attacks.total}
        </span>
        /{TOKENS_PER_PLAYER}
      </span>
    )
  },
  {
    key: 'score',
    header: 'Score',
    headerTitle: 'Estimated contribution after capping zone bonuses',
    align: 'right',
    sortable: false,
    className: 'w-20 sm:w-24 xl:w-32',
    render: (p) => (
      <span className="block space-y-1 font-semibold text-primary-wh40k">
        <span>{number.format(p.attacks.points)}</span>
        <span
          aria-hidden="true"
          className="block h-1 w-full overflow-hidden rounded-full bg-(--card-border)"
        >
          <span
            className={
              'block h-full rounded-full ' +
              (p.side === 'guild' ? 'bg-(--accent)' : 'bg-(--warning)')
            }
            style={{ width: p.relativeScore + '%' }}
          />
        </span>
      </span>
    )
  }
]
function roster(players: PlayerStats[], side: Side, high: number): Player[] {
  return rankPlayers(players).map((p, index) => ({
    ...p,
    rank: index + 1,
    side,
    relativeScore: (100 * p.attacks.points) / high,
    playerName:
      p.playerName && p.playerName !== p.playerId
        ? p.playerName
        : 'Unknown player'
  }))
}

function Leaderboard({
  rows,
  name,
  label,
  winner,
  visible
}: {
  rows: Player[]
  name?: string
  label: string
  winner: boolean
  visible: boolean
}) {
  return (
    <Panel
      flush
      className={visible ? '' : 'hidden md:block'}
      title={
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 wrap-anywhere">{name || label}</span>
          {winner && (
            <>
              <Crown
                className="size-4 shrink-0 text-(--warning)"
                aria-hidden="true"
              />
              <span className="sr-only">Winner</span>
            </>
          )}
        </span>
      }
      kicker={name ? label : undefined}
      headingLevel={3}
    >
      {rows.length ? (
        <DataTable
          aria-label={label + ' contributions'}
          columns={columns}
          rows={rows}
          rowKey={(p) => p.playerId}
          density="compact"
          tableClassName="table-fixed"
        />
      ) : (
        <p className="p-(--kit-pad) text-sm text-secondary-wh40k">
          No recorded players on this side.
        </p>
      )}
    </Panel>
  )
}

function Rankings({ board, war }: { board: WarBoardSides; war?: WarInfo }) {
  const [side, choose] = useState<Side>('guild')
  const [search, update] = useState('')
  const [usage, filter] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const query = search.trim().toLowerCase()
  const full = useMemo(() => {
    const high = Math.max(
      1,
      ...board.guild.map((p) => p.attacks.points),
      ...board.opponent.map((p) => p.attacks.points)
    )
    return {
      guild: roster(board.guild, 'guild', high),
      opponent: roster(board.opponent, 'opponent', high)
    }
  }, [board])
  const filtered = !!(usage || query)
  const match = (p: Player) => {
    if (!p.playerName.toLowerCase().includes(query)) return false
    const tokens = p.attacks.total
    switch (usage) {
      case 'none':
        return tokens === 0
      case 'some':
        return tokens > 0 && tokens < TOKENS_PER_PLAYER
      case 'all-used':
        return tokens === TOKENS_PER_PLAYER
      default:
        return true
    }
  }
  const guild = full.guild.filter(match)
  const opponent = full.opponent.filter(match)
  const total = guild.length + opponent.length
  const recorded = war?.result ? resolveOutcome(war) : 'pending'
  const populated = full.guild.length + full.opponent.length > 0
  return (
    <>
      <WarBoardTotals
        guild={computeTotals(full.guild)}
        opponent={computeTotals(full.opponent)}
        failures={board.failureDataAvailable === true}
      />
      {populated && (
        <section
          className="space-y-(--kit-gap)"
          aria-label="Player contributions"
        >
          <FilterBar
            inlineSearch
            search={
              <label className="relative min-w-0 flex-1 basis-40">
                <span className="sr-only">Find a player on either side</span>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  ref={input}
                  value={search}
                  onChange={(e) => update(e.target.value)}
                  placeholder="Find a player"
                  className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) pr-2 pl-9 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
                />
              </label>
            }
            activeCount={Number(!!search) + Number(!!usage)}
            onReset={() => {
              update('')
              filter('')
              input.current?.focus()
            }}
            primaryFilters={
              <>
                <select
                  className="min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--card-bg) pl-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
                  aria-label="Filter by token use"
                  value={usage}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">Token use</option>
                  <option value="none">0 used</option>
                  <option value="some">1–9 used</option>
                  <option value="all-used">10 used</option>
                </select>
                {!filtered && (
                  <SegmentedToggle<Side>
                    label="Roster"
                    value={side}
                    onChange={choose}
                    className="w-full md:hidden"
                    options={[
                      {
                        label: 'Your guild · ' + full.guild.length,
                        value: 'guild'
                      },
                      {
                        label: 'Opponent · ' + full.opponent.length,
                        value: 'opponent'
                      }
                    ]}
                  />
                )}
              </>
            }
            resultCount={
              filtered &&
              (total === 0
                ? 'No matching players. Try a different name or token filter.'
                : total +
                  ' ' +
                  (total === 1 ? 'match' : 'matches') +
                  ' across both rosters · Original ranks shown')
            }
          />
          {total > 0 && (
            <div
              className={
                filtered && (!guild.length || !opponent.length)
                  ? 'grid min-w-0'
                  : 'grid items-start gap-(--kit-gap) md:grid-cols-2'
              }
            >
              {(!filtered || guild.length > 0) && (
                <Leaderboard
                  rows={guild}
                  name={war?.guild.guildName}
                  label="Your guild"
                  visible={!!filtered || side === 'guild'}
                  winner={recorded === 'guild'}
                />
              )}
              {(!filtered || opponent.length > 0) && (
                <Leaderboard
                  rows={opponent}
                  name={war?.opponent.guildName}
                  label="Opponent"
                  visible={!!filtered || side === 'opponent'}
                  winner={recorded === 'opponent'}
                />
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}

export default function BoardClient({ warId }: { warId: string }) {
  const { data: war } = useWarInfo(warId)
  const { data, error, isLoading, isFetching, refetch } = useWarBoard(warId)
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      {error && (
        <WarReadNotice
          area="board"
          stale={!!data}
          busy={isFetching}
          retry={() => void refetch()}
        />
      )}
      {isLoading && (
        <div role="status">
          <span className="sr-only">Loading contributions…</span>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}
      {data && <Rankings key={warId} board={data} war={war} />}
    </div>
  )
}
