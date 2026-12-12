'use client'

import { useState } from 'react'
import {
  ChartNoAxesCombined,
  ArrowDownRight,
  ArrowUpRight,
  Minus
} from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { cn } from '@tacticus/ui-kit'
import { getLeaderboardRowKey } from './model'
import type { EnhancedPlayerStats } from './types'

type Ranks = Array<number | null>
function battleRanks(player: EnhancedPlayerStats): Ranks {
  return (
    player.rankHistory ?? [
      null,
      null,
      null,
      null,
      player.priorSeasonRank ?? null,
      player.currentRank ?? null
    ]
  )
}

export function RankBadge({ rank }: { rank: number | null }) {
  return (
    <span
      className={cn(
        'inline-flex min-h-7 min-w-8 items-center justify-center rounded-md border px-1.5 text-sm font-bold tabular-nums',
        rank != null && rank <= 3
          ? 'border-[color-mix(in_srgb,var(--accent)_58%,var(--card-border))] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-primary-wh40k'
          : 'border-transparent text-secondary-wh40k'
      )}
    >
      {rank == null ? (
        <>
          <span className="sr-only">Unranked</span>—
        </>
      ) : (
        '#' + rank
      )}
    </span>
  )
}

export function RankChange({ change }: { change: number | undefined }) {
  if (change == null)
    return (
      <span className="text-secondary-wh40k">
        <span className="sr-only">No prior rank</span>—
      </span>
    )
  const Arrow = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus
  return (
    <span className="inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums text-primary-wh40k">
      <Arrow
        className={cn(
          'size-4',
          change > 0
            ? 'text-(--success)'
            : change < 0
              ? 'text-(--danger)'
              : 'text-secondary-wh40k'
        )}
        aria-hidden
      />
      <span className="sr-only">
        {change === 0 ? 'Unchanged' : change > 0 ? 'Up' : 'Down'}{' '}
      </span>
      {Math.abs(change)}
    </span>
  )
}

/** Higher on the chart means closer to #1. No interpolated seasons. */
function RankPlot({
  primary,
  comparison,
  small = false
}: {
  primary: Ranks
  comparison?: Ranks
  small?: boolean
}) {
  const width = small ? 76 : 456,
    height = small ? 28 : 120,
    margin = small ? 4 : 12
  const last = Math.max(
    2,
    ...[...primary, ...(comparison ?? [])].map((rank) => rank ?? 1)
  )
  const x = (slot: number) =>
    margin + (slot * (width - margin * 2)) / (primary.length - 1)
  const y = (rank: number) =>
    margin + ((rank - 1) * (height - margin * 2)) / (last - 1)
  const series = (ranks: Ranks, second = false) => (
    <g
      stroke={second ? 'var(--text-secondary)' : 'var(--accent)'}
      fill={second ? 'var(--dropdown-bg-solid)' : 'var(--accent)'}
    >
      {ranks.map((rank, slot) => {
        if (rank == null) return null
        const previous = ranks[slot - 1]
        return (
          <g key={x(slot)}>
            {previous != null && (
              <line
                x1={x(slot - 1)}
                x2={x(slot)}
                y1={y(previous)}
                y2={y(rank)}
                strokeWidth={small ? 1.75 : 3}
                strokeDasharray={second ? '6 5' : undefined}
                strokeLinecap="round"
              />
            )}
            {second ? (
              <rect
                x={x(slot) - 4}
                y={y(rank) - 4}
                width="8"
                height="8"
                strokeWidth="2"
              />
            ) : (
              <circle
                cx={x(slot)}
                cy={y(rank)}
                r={small ? 2 : 4.5}
                stroke={small ? 'none' : 'var(--dropdown-bg-solid)'}
                strokeWidth="1.5"
              />
            )}
          </g>
        )
      })}
    </g>
  )
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      className={small ? 'h-7 w-[76px]' : 'w-full'}
    >
      {!small &&
        [1, (last + 1) / 2, last].map((rank) => (
          <line
            key={rank}
            x1={margin}
            x2={width - margin}
            y1={y(rank)}
            y2={y(rank)}
            stroke="var(--card-border)"
            strokeDasharray="3 3"
          />
        ))}
      {series(primary)}
      {comparison && series(comparison, true)}
    </svg>
  )
}

type Player = EnhancedPlayerStats
export function RankHistoryButton({
  player,
  onHistory,
  compact = false
}: {
  player: Player
  onHistory: (player: Player) => void
  compact?: boolean
}) {
  if (player.currentRank == null)
    return <span className="text-xs text-secondary-wh40k">Unranked</span>
  const hasTrend = battleRanks(player).some(
    (value, i) => i < 5 && value != null
  )
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) hover:inset-ring-1"
      onClick={() => onHistory(player)}
      aria-label={
        'Rank history for ' +
        player.displayName +
        (!compact && hasTrend
          ? player.rankChange == null
            ? ', no prior rank'
            : player.rankChange === 0
              ? ', unchanged 0'
              : (player.rankChange > 0 ? ', up ' : ', down ') +
                Math.abs(player.rankChange)
          : '')
      }
      aria-haspopup="dialog"
      title="View and compare battle ranks"
    >
      {hasTrend ? (
        <RankPlot small primary={battleRanks(player)} />
      ) : (
        <ChartNoAxesCombined aria-hidden className="size-4" />
      )}
      {compact || !hasTrend ? (
        <span>History</span>
      ) : (
        <RankChange change={player.rankChange} />
      )}
    </button>
  )
}

interface HistoryProps {
  season: string
  player: Player
  players: Player[]
  guildLabels: Record<string, string>
  scoringBasisLabel: string
  onClose: () => void
}
export function RankHistoryDialog({
  season,
  player,
  players,
  guildLabels,
  scoringBasisLabel,
  onClose
}: HistoryProps) {
  const [choice, setChoice] = useState('')
  const options = players
    .filter((p) => p.currentRank != null && p.stableKey !== player.stableKey)
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
  const other = options.find((p) => getLeaderboardRowKey(p) === choice)
  const guild = (p: Player) =>
    guildLabels[p.Guild] ?? formatGuildDisplayLabel(null, p.Guild)
  const primary = battleRanks(player)
  const comparison = other ? battleRanks(other) : undefined
  const seasons = primary.map((_, index) => String(Number(season) - 5 + index))
  const missing = <span className="text-secondary-wh40k">No rank</span>
  const rank = (value: number | null | undefined) =>
    value == null ? missing : '#' + value
  return (
    <ModalShell
      size="md"
      ariaLabel={'Rank history for ' + player.displayName}
      onClose={onClose}
    >
      <div className="space-y-1 wrap-anywhere">
        <p className="text-xs font-medium text-secondary-wh40k">
          Season {season} · {guild(player)}
        </p>
        <h2 className="text-lg font-bold text-primary-wh40k">
          {player.displayName}
        </h2>
        <div className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-semibold">
            Battle rank #{player.currentRank}
          </span>
          <RankChange change={player.rankChange} />
          {scoringBasisLabel !== 'Battle Weighted' &&
            player.scoreRank != null && (
              <span className="text-xs text-secondary-wh40k">
                {scoringBasisLabel} #{player.scoreRank}
              </span>
            )}
        </div>
      </div>
      {options.length > 0 && (
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium text-secondary-wh40k">
          Compare with
          <select
            className="h-11 min-w-0 max-w-full flex-1 basis-48 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base text-(--input-text) sm:text-sm"
            value={choice}
            onChange={(event) => setChoice(event.target.value)}
          >
            <option value="">No comparison</option>
            {options.map((p) => (
              <option
                key={getLeaderboardRowKey(p)}
                value={getLeaderboardRowKey(p)}
              >
                {p.displayName} · {guild(p)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div>
        <p className="mb-2 text-xs text-secondary-wh40k">
          Battle ranks over six seasons. Higher is better. Gaps mean no recorded
          rank.
        </p>
        <div className="rounded-xl border border-(--card-border) bg-(--bg-secondary) px-2 py-2">
          <RankPlot primary={primary} comparison={comparison} />
          <div
            aria-hidden
            className="flex justify-between text-xs tabular-nums text-secondary-wh40k"
          >
            {seasons.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
        </div>
      </div>
      <table
        aria-label="Battle rank by season"
        className="w-full table-fixed text-right text-sm tabular-nums text-primary-wh40k"
      >
        <thead className="text-xs text-secondary-wh40k">
          <tr>
            <th scope="col" className="w-14 py-2 text-left">
              Season
            </th>
            <th scope="col" className="px-1 wrap-anywhere">
              <span
                aria-hidden
                className="mr-1 inline-block size-2.5 rounded-full bg-(--accent)"
              />
              {player.displayName}
            </th>
            {other && (
              <th scope="col" className="pl-1 wrap-anywhere">
                <span
                  aria-hidden
                  className="mr-1 inline-block size-2.5 border-2 border-current"
                />
                {other.displayName}
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-(--card-border)">
          {seasons.map((s, i) => (
            <tr
              key={s}
              className={s === season ? 'font-bold bg-(--hover-bg)' : ''}
            >
              <th scope="row" className="py-1.5 pl-1 text-left font-medium">
                {s}
              </th>
              <td className="pr-1">{rank(primary[i])}</td>
              {comparison && <td className="pr-1">{rank(comparison[i])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </ModalShell>
  )
}
