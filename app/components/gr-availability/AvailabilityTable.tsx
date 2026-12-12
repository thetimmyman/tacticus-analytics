'use client'

import { useRef, useState } from 'react'
import {
  ConnectionStatus,
  DataTable,
  StatusDot,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { X, Timer, Bomb } from 'lucide-react'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { cooldownSeconds, shortCooldown } from './parse'
import type { PlayerAvailability } from './types'

interface AvailabilityTableProps {
  sortedPlayers: PlayerAvailability[]
  hasMounted: boolean
  guild?: string
  season?: string
}
type Member = PlayerAvailability & {
  nextToken: number | null
  nextBomb: number | null
  lastBattle: number | null
}
const dateLabel = (ms: number | null) =>
  ms === null
    ? '—'
    : new Date(ms).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      })
function tokens(p: Member) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
      {p.tokens_available}/3
      {p.tokens_available >= 3 && (
        <StatusDot status="warning" title="At the token cap" />
      )}
    </span>
  )
}
function source(p: Member) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-secondary-wh40k">
      {p.data_source === 'live' ? (
        <ConnectionStatus status="connected" size="sm" showLabel={false} />
      ) : p.has_api_key ? (
        <ConnectionStatus status="disconnected" size="sm" showLabel={false} />
      ) : null}
      {p.data_source === 'live'
        ? 'Live'
        : p.data_source === 'calculated'
          ? 'Estimated'
          : 'Default'}
    </span>
  )
}
const tokenTime = (p: Member) =>
  p.tokens_available >= 3 ? 'At cap' : shortCooldown(p.nextToken)
const bombTime = (p: Member) =>
  p.bombs_available > 0 ? 'Ready' : shortCooldown(p.nextBomb)

export function AvailabilityTable({
  sortedPlayers,
  hasMounted,
  guild,
  season
}: AvailabilityTableProps) {
  const input = useRef<HTMLInputElement>(null)
  const [term, find] = useState('')
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'tokens_available',
    direction: 'desc'
  })
  const missing =
    sort.direction === 'asc' ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER
  const matches = sortedPlayers.filter((p) =>
    p.display_name.toLowerCase().includes(term.trim().toLowerCase())
  )
  const rows: Member[] = matches.map((p) => {
    const ms = p.last_battle_time ? Date.parse(p.last_battle_time) : Number.NaN
    return {
      ...p,
      nextToken:
        p.tokens_available >= 3
          ? null
          : cooldownSeconds(p.token_cooldown || p.time_to_next_token),
      nextBomb: p.bombs_available > 0 ? null : cooldownSeconds(p.bomb_cooldown),
      lastBattle: Number.isFinite(ms) ? ms : null
    }
  })
  function player(p: Member) {
    return (
      <PlayerLink
        playerName={p.display_name}
        season={season}
        guild={guild}
        className="flex min-h-11 min-w-0 items-center py-1 text-left text-sm font-semibold wrap-anywhere"
      >
        {p.display_name}
      </PlayerLink>
    )
  }
  const base = {
    headerClassName: 'text-xs text-right',
    className: 'text-right px-1.5 py-1 text-sm tabular-nums',
    align: 'right' as const
  }
  const columns: DataTableColumn<Member>[] = [
    {
      key: 'display_name',
      header: 'Player',
      sortValue: (p) => p.display_name,
      headerClassName: 'text-xs text-left',
      className: 'min-w-32 px-1.5 py-1 text-left',
      render: (p) => (
        <div className="flex items-center justify-between gap-2">
          {player(p)}
          {source(p)}
        </div>
      )
    },
    {
      ...base,
      key: 'tokens_available',
      header: 'Tokens',
      sortValue: (p) => p.tokens_available,
      render: tokens
    },
    {
      ...base,
      key: 'nextToken',
      header: 'Next token',
      sortValue: (p) => p.nextToken ?? missing,
      render: tokenTime
    },
    {
      ...base,
      key: 'bombs_available',
      header: 'Bombs',
      sortValue: (p) => p.bombs_available,
      render: (p) => p.bombs_available
    },
    {
      ...base,
      key: 'nextBomb',
      header: 'Next bomb',
      sortValue: (p) => p.nextBomb ?? missing,
      render: bombTime
    },
    {
      ...base,
      key: 'lastBattle',
      header: 'Last battle',
      sortValue: (p) => p.lastBattle ?? missing,
      render: (p) => (hasMounted ? dateLabel(p.lastBattle) : '—')
    },
    {
      ...base,
      key: 'battles_with_damage',
      header: 'Battles',
      sortValue: (p) => p.battles_with_damage,
      render: (p) => p.battles_with_damage
    }
  ]
  return (
    <div className="min-w-0 space-y-2 border-t border-(--card-border) pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-40">
          <input
            ref={input}
            type="search"
            value={term}
            onChange={(e) => find(e.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-3 pr-12 text-base text-(--input-text) sm:text-sm [&::-webkit-search-cancel-button]:hidden"
            aria-label="Find a player"
            placeholder="Find a player"
          />
          {term && (
            <button
              type="button"
              aria-label="Clear player search"
              className="absolute inset-y-0 right-0 flex size-11 items-center justify-center rounded-lg hover:bg-(--hover-bg)"
              onClick={() => {
                find('')
                input.current?.focus()
              }}
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
        <span role="status" className="text-xs text-secondary-wh40k">
          {rows.length} of {sortedPlayers.length}
        </span>
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(p) => p.player_id}
        sort={sort}
        onSortChange={setSort}
        density="compact"
        empty={
          <p className="py-4 text-center text-sm text-secondary-wh40k">
            No matching players.
          </p>
        }
        mobileCard={(p) => (
          <div className="-my-1.5 min-w-0 text-sm tabular-nums">
            <div className="flex items-center justify-between gap-2">
              {player(p)}
              {source(p)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <span className="sr-only">Tokens </span>
                <span aria-hidden className="flex gap-0.5">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={
                        'h-2.5 w-2 -skew-x-12 rounded-xs ' +
                        (n > p.tokens_available
                          ? 'bg-(--card-border)'
                          : p.tokens_available >= 3
                            ? 'bg-orange-500'
                            : 'bg-(--accent)')
                      }
                    />
                  ))}
                </span>
                {p.tokens_available}/3
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer size={15} aria-hidden className="text-secondary-wh40k" />
                <span className="sr-only">Next token </span>
                {tokenTime(p)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Bomb size={15} aria-hidden className="text-secondary-wh40k" />
                <span className="sr-only">Bomb </span>
                {bombTime(p)}
              </span>
            </div>
            <div className="mt-1 mb-3 flex flex-wrap items-center justify-between gap-x-2 text-xs text-secondary-wh40k">
              <span>
                Last battle {hasMounted ? dateLabel(p.lastBattle) : '—'}
              </span>
              <span>
                {p.battles_with_damage}{' '}
                {p.battles_with_damage === 1 ? 'battle' : 'battles'}
              </span>
            </div>
          </div>
        )}
      />
    </div>
  )
}
