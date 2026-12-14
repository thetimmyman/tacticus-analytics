'use client'

import { memo } from 'react'
import Image from 'next/image'
import { ChevronDown } from 'lucide-react'
import { knownBalance } from './player-usage'
import { formatNumber } from '@/app/lib/utils/number-format'
import type { TotalStats, PlayerTokens } from './types'
import { formatShortDuration } from './utils'

interface SummaryStatsProps {
  totalStats: TotalStats
  totalTokensAvailable: number
  totalBurned: number
  totalOvercapped?: number
  players: PlayerTokens[]
  showBurned?: boolean
  balance?: number | null
  onBalance?: (value: number | null) => void
}

function SummaryStats({
  totalStats,
  totalTokensAvailable,
  totalBurned,
  totalOvercapped,
  players,
  showBurned = false,
  balance = null,
  onBalance
}: SummaryStatsProps) {
  const balances = players.map(knownBalance)
  const known = balances.filter((n) => n !== null).length
  const unknown = players.length - known
  const full = balances.filter((n) => n === 3).length
  const recharge = players.flatMap((p) =>
    p.tokenNextSeconds && p.tokenNextSeconds > 0 && (knownBalance(p) ?? 3) < 3
      ? [p.tokenNextSeconds]
      : []
  )
  const sources = [
    ['live', 'Live'],
    ['calculated', 'Estimated'],
    ['cached', 'Cached'],
    ['default', 'Default']
  ].map(([key, name]) => ({
    name,
    count: players.filter((p) => (p.dataSource ?? 'default') === key).length
  }))
  const recorded = players.filter((p) => p.timeOverCapSeconds != null).length
  const measured = players.filter((p) => p.burnedTokensUsage != null).length
  const bombs = players.filter((p) => p.bombsAvailable != null).length
  const extra = [
    ['Most used', formatNumber(totalStats.maxTokens)],
    ['Avg. used', totalStats.averageUsage.toFixed(1)],
    ['Avg. ready', known ? (totalTokensAvailable / known).toFixed(1) : '—'],
    [
      'Avg. refill',
      recharge.length
        ? formatShortDuration(
            recharge.reduce((a, b) => a + b, 0) / recharge.length
          )
        : '—'
    ],
    [
      'With bombs',
      bombs ? totalStats.bombsAvailableCount + ' of ' + bombs : '—'
    ]
  ]
  return (
    <section
      aria-label="Season totals"
      className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k tabular-nums"
    >
      <div className="grid min-w-0 gap-3 p-(--kit-pad) lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--accent)_12%,transparent),transparent_70%)]">
        <div className="flex items-center gap-3">
          <Image
            src="/images/tokens/ui_icon_resource_token_battle_guildboss.png"
            alt=""
            width={54}
            height={54}
            className="size-12 shrink-0 object-contain drop-shadow-sm sm:size-14"
            unoptimized
          />
          <div className="min-w-0">
            <h2 className="font-mono text-micro font-semibold uppercase tracking-[0.09em] text-secondary-wh40k">
              Tokens ready
            </h2>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
              <strong className="text-3xl leading-tight font-bold tracking-tight">
                {known ? formatNumber(totalTokensAvailable) : '—'}
              </strong>
              <span className="text-sm font-medium text-secondary-wh40k">
                {known
                  ? full + ' at cap · ' + (known - full) + ' below cap'
                  : 'No balances reported'}
              </span>
            </p>
          </div>
        </div>
        {onBalance && known > 0 && (
          <div
            role="group"
            aria-label="Filter players by available tokens"
            className="grid min-w-0 grid-cols-4 gap-1.5"
          >
            {[3, 2, 1, 0].map((n) => {
              const count = balances.filter((value) => value === n).length
              return (
                <button
                  type="button"
                  key={n}
                  className="no-transition flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-(--card-border) bg-(--surface-well) px-0.5 py-1 text-xs hover:bg-(--hover-bg) hover:inset-ring-1 aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
                  aria-pressed={balance === n}
                  onClick={() => onBalance(n === balance ? null : n)}
                >
                  <span className="font-mono text-micro font-semibold uppercase tracking-[0.06em] text-secondary-wh40k">
                    {n} {n === 1 ? 'token' : 'tokens'}
                  </span>
                  <span aria-hidden className="flex gap-1">
                    {[1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={
                          'h-2 w-3 -skew-x-12 rounded-xs ' +
                          (i > n
                            ? 'bg-(--card-border)'
                            : n === 3
                              ? 'bg-orange-500'
                              : 'bg-(--accent)')
                        }
                      />
                    ))}
                  </span>
                  <span className="inline-flex flex-wrap items-baseline justify-center gap-x-1">
                    <strong className="text-sm">{count}</strong>{' '}
                    {count === 1 ? 'player' : 'players'}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      <dl className="grid grid-cols-3 divide-x divide-(--card-border) border-y border-(--card-border) py-2">
        {[
          ['Used', formatNumber(totalStats.totalTokens)],
          [
            'Behind pace',
            showBurned && measured ? formatNumber(totalBurned) : '—'
          ],
          [
            'Overcapped',
            showBurned && recorded && totalOvercapped != null
              ? formatNumber(totalOvercapped)
              : '—'
          ]
        ].map(([label, metric]) => (
          <div key={label} className="text-center">
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {label}
            </dt>
            <dd className="mt-0.5 font-mono text-lg font-bold tracking-tight">
              {metric}
            </dd>
          </div>
        ))}
      </dl>
      <details className="group px-(--kit-pad)">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 rounded-lg text-xs font-semibold text-secondary-wh40k [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-wrap gap-x-3">
            {sources
              .filter((s) => s.count)
              .map((source) => (
                <span key={source.name}>
                  {source.count} {source.name}
                </span>
              ))}
            {unknown > 0 && <span>{unknown} unknown</span>}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-primary-wh40k">
            Details
            <ChevronDown
              size={15}
              aria-hidden
              className="group-open:rotate-180"
            />
          </span>
        </summary>
        <dl className="grid grid-cols-3 gap-2 border-t border-(--card-border) py-2 sm:grid-cols-5">
          {extra.map(([name, metric]) => (
            <div key={name}>
              <dt className="text-xs text-secondary-wh40k">{name}</dt>
              <dd className="text-sm font-semibold">{metric}</dd>
            </div>
          ))}
        </dl>
        <p className="pb-3 text-sm text-secondary-wh40k">
          Behind pace estimates the gap to the guild’s most active member.
          Overcapped counts full recharge cycles spent at 3/3. {recorded} of{' '}
          {players.length} players have time-at-cap records. Season totals cover
          all rarities.
        </p>
      </details>
    </section>
  )
}
export default memo(SummaryStats)
