'use client'

import { ArrowUpRight } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { PlayerAggregateRow } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import { scoreLabel, signed } from './performance-display'
import type {
  CompareMode,
  PerformanceMode,
  PreparedPerformanceSummary,
  PerformanceBossStats
} from './types'

export interface MemberScope {
  guild: string
  season: string
  historical: boolean
  encounters: readonly (PerformanceBossStats & {
    user_id?: string | null
    encounterId?: number | null
  })[]
  review: (name: string) => void
}

interface MemberResultProps {
  player: PreparedPerformanceSummary
  score: number | null
  rank: number
  metric?: PlayerAggregateRow
  mode: PerformanceMode
  compareMode: CompareMode
  tokenModeActive: boolean
  scope?: MemberScope
}
export function MemberResult({
  player,
  score,
  rank,
  metric,
  mode,
  compareMode,
  tokenModeActive,
  scope
}: MemberResultProps) {
  const target = mode === 'target-weighted'
  const tokens = mode === 'token-weighted' && tokenModeActive
  const cluster = compareMode.startsWith('cluster')
  const label = cluster ? 'cluster' : 'guild'
  const mainsOnly = compareMode.endsWith('-boss')
  const rows =
    scope && !scope.historical && !target
      ? scope.encounters
          .filter((row) => {
            const id = row.user_id || row.player_id || row.userId
            return id && player.playerId
              ? id === player.playerId
              : row.displayName === player.displayName
          })
          .map((row) => ({
            ...row,
            result: cluster ? row.vs_cluster_pct : row.vs_guild_pct
          }))
          .filter((row) => Number.isFinite(row.result))
          .sort((a, b) => b.result - a.result)
      : []
  const stats = target
    ? [
        ['Tokens', metric?.tokensSpent ?? '—'],
        [
          'Scored encounters',
          metric ? metric.scoredBossCount + '/' + metric.bossCount : '—'
        ]
      ]
    : [
        ['Boss hits', player.boss_hits],
        ...(!mainsOnly ? [['Prime hits', player.prime_hits]] : []),
        [
          mainsOnly ? 'Bosses' : 'Battles',
          mainsOnly ? player.bosses_played : player.total_battles
        ]
      ]
  const high = rows[0]
  const low = rows.length > 1 ? rows[rows.length - 1] : null
  return (
    <section
      className="min-w-0 space-y-3 rounded-xl border border-(--card-border) bg-[color-mix(in_srgb,var(--accent)_4%,var(--card-bg))] p-(--kit-pad)"
      aria-label="Member detail"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-(--card-border) pb-2">
        <span className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
          Rank {rank}
        </span>
        <h3 className="mr-auto min-w-0 text-base font-bold wrap-anywhere">
          {player.displayName}
        </h3>
        <strong className="font-mono text-lg tabular-nums">
          {scoreLabel(score, target)}
        </strong>
      </div>
      <dl className="grid min-w-0 grid-flow-col auto-cols-fr gap-2">
        {stats.map(([name, value]) => (
          <div key={name}>
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {name}
            </dt>
            <dd className="mt-0.5 font-mono text-lg font-bold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {tokens && (
        <p className="text-sm text-secondary-wh40k">
          Battle result{' '}
          <strong className="text-primary-wh40k">
            {signed(player.basePerformanceValue)}
          </strong>{' '}
          with a token multiplier of{' '}
          <strong className="text-primary-wh40k">
            {player.tokenRatioApplied.toFixed(2)}×
          </strong>
          .
        </p>
      )}
      {target && (
        <p className="text-sm text-secondary-wh40k">
          {score == null
            ? 'No scored encounters for this player.'
            : score === 1
              ? 'On target.'
              : Math.abs(Number(((score - 1) * 100).toFixed(1))) +
                '% ' +
                (score > 1 ? 'above' : 'below') +
                ' expected damage per token.'}
        </p>
      )}
      {high && (
        <div className="space-y-1.5 border-t border-(--card-border) pt-2">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
            Battle results vs {label}
          </p>
          {[high, low].map(
            (row, i) =>
              row && (
                <div
                  key={row === high ? 'highest' : 'lowest'}
                  className="flex min-w-0 items-center gap-2"
                >
                  <BossPortrait
                    bossName={row.boss_name}
                    size="small"
                    variant="thumbnail"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-secondary-wh40k">
                      {low ? (i ? 'Lowest' : 'Highest') : 'Only encounter'} ·{' '}
                      {row.battle_count}{' '}
                      {row.battle_count === 1 ? 'battle' : 'battles'}
                    </span>
                    <span className="block text-sm font-semibold wrap-anywhere">
                      {getBossDisplayName(row.boss_name)}
                      {row.encounterId ? ' · Prime ' + row.encounterId : ''}
                    </span>
                  </span>
                  <strong className="text-sm tabular-nums">
                    {signed(row.result)}
                  </strong>
                </div>
              )
          )}
        </div>
      )}
      {scope && (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          {!scope.historical && !target && high && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
              onClick={() => scope.review(player.displayName)}
            >
              Boss details
            </button>
          )}
          <PlayerLink
            playerName={player.displayName}
            guild={scope.guild}
            season={scope.season}
            hideWhenUnavailable
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-semibold"
          >
            Player report{scope.historical ? ' · S' + scope.season : ''}
            <ArrowUpRight aria-hidden className="size-4" />
          </PlayerLink>
        </div>
      )}
    </section>
  )
}
