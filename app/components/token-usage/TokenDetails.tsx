'use client'

import { ArrowUpRight } from 'lucide-react'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { formatNumber } from '@/app/lib/utils/number-format'
import { formatShortDuration } from './utils'
import {
  knownBalance,
  levels,
  tokenMetric,
  tokenMetricLabel
} from './player-usage'
import type { PlayerTokens } from './types'

const sourceName = {
  live: 'Live balance',
  calculated: 'Estimated balance',
  cached: 'Saved balance',
  default: 'Default balance'
}
const number = (value: number | null | undefined) =>
  value == null ? '—' : formatNumber(value)

export function TokenDetails({
  player,
  guild,
  season,
  hasHistory,
  showForecast
}: {
  player: PlayerTokens
  guild?: string
  season?: string
  hasHistory: boolean
  showForecast: boolean
}) {
  const ready = knownBalance(player)
  const breakdown = [
    ['Boss tokens', number(player.bossTokens)],
    ['Prime tokens', number(player.primeTokens)],
    [
      'Damage / token',
      tokenMetricLabel(tokenMetric(player, 'efficiency'), 'efficiency')
    ],
    [
      'Tokens / loop',
      tokenMetricLabel(tokenMetric(player, 'avgPerLoop'), 'avgPerLoop')
    ],
    [
      'Five-season avg.',
      tokenMetricLabel(tokenMetric(player, 'historical'), 'historical')
    ]
  ]
  const general = [
    [
      'Next token',
      ready === 3
        ? 'At cap'
        : (formatShortDuration(player.tokenNextSeconds) ?? '—')
    ],
    ['Bombs ready', number(player.bombsAvailable)],
    ['Behind pace', number(player.burnedTokensUsage)],
    ['Overcapped', number(player.overcappedTokens)],
    ['Time at cap', formatShortDuration(player.timeOverCapSeconds) ?? '—']
  ]
  const projection = showForecast ? player.projection : null
  return (
    <div
      role="region"
      aria-label={player.displayName + ' token details'}
      className="space-y-2 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) p-(--kit-pad) text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="font-semibold">
          {ready == null
            ? 'Balance unavailable'
            : sourceName[player.dataSource ?? 'default']}
        </p>
        <PlayerLink
          playerName={player.displayName}
          guild={guild}
          season={season}
          hideWhenUnavailable
          className="inline-flex min-h-11 items-center gap-1 rounded-lg font-semibold"
        >
          Player report <ArrowUpRight aria-hidden size={15} />
        </PlayerLink>
      </div>
      <dl className="grid min-w-0 grid-cols-2 gap-2 tabular-nums min-[380px]:grid-cols-3 md:grid-cols-5">
        {[...general, ...(hasHistory ? breakdown : [])].map(
          ([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-secondary-wh40k">{label}</dt>
              <dd className="font-semibold wrap-anywhere">{value}</dd>
            </div>
          )
        )}
      </dl>
      {hasHistory && (
        <dl className="flex flex-wrap gap-x-3 gap-y-1 border-t border-(--card-border) pt-2">
          {levels.map(({ key, name, color }) =>
            player.tokensByRarity[key] > 0 ? (
              <div key={key} className="flex items-baseline gap-1">
                <dt className="inline-flex items-center gap-1 text-xs text-secondary-wh40k">
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ background: color }}
                  />
                  {name}
                </dt>
                <dd className="font-semibold">{player.tokensByRarity[key]}</dd>
              </div>
            ) : null
          )}
        </dl>
      )}
      {projection && (
        <p className="border-t border-(--card-border) pt-2 text-sm text-secondary-wh40k">
          Projected by season end{' '}
          <strong className="text-primary-wh40k">
            {projection.tokens_at_season_end}
          </strong>{' '}
          · {projection.tokens_will_regen} more to regenerate.{' '}
          {projection.will_cap &&
            'At risk of losing about ' +
              projection.estimated_cap_waste +
              ' to the cap.'}
        </p>
      )}
    </div>
  )
}
