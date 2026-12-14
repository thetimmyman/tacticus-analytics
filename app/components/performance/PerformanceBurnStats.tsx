'use client'

import { formatNumber } from '@/app/lib/utils/number-format'
import { formatShortDuration } from '@/app/components/token-usage/utils'

interface BurnPlayerStat {
  displayName: string
  burnedTokens: number
  overcappedTokens: number
  timeOverCapSeconds: number
}

interface BurnSummary {
  hasData: boolean
  totalBurnedTokens: number
  totalOvercappedTokens: number
  playersWithBurnedTokens: number
  totalTimeOverCapSeconds: number
  topBurnedPlayers: BurnPlayerStat[]
}

interface PerformanceBurnStatsProps {
  season: string
  burnSummary: BurnSummary
  isLoading?: boolean
}

function formatOverCap(seconds: number): string {
  return formatShortDuration(seconds) ?? '0m'
}

export function PerformanceBurnStats({
  season,
  burnSummary,
  isLoading = false
}: PerformanceBurnStatsProps) {
  const stats = [
    ['Behind pace', formatNumber(burnSummary.totalBurnedTokens)],
    ['Overcapped', formatNumber(burnSummary.totalOvercappedTokens)],
    [
      'Players Behind Pace 1+',
      formatNumber(burnSummary.playersWithBurnedTokens)
    ],
    ['Total Time Over Cap', formatOverCap(burnSummary.totalTimeOverCapSeconds)]
  ]
  return (
    <section className="space-y-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k">
      <header>
        <p className="text-xs font-semibold text-secondary-wh40k">
          Season {season} · Ranked players
        </p>
        <h2 className="text-lg font-semibold">Token Waste Snapshot</h2>
      </header>
      {isLoading ? (
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading burn statistics...
        </p>
      ) : !burnSummary.hasData ? (
        <p className="text-sm text-secondary-wh40k">
          Burn statistics are not available for this guild and season yet.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 tabular-nums lg:grid-cols-4">
            {stats.map(([label, metric]) => (
              <div
                key={label}
                className="flex flex-col justify-between border-l-2 border-(--accent) pl-2"
              >
                <dt className="text-xs font-medium text-secondary-wh40k">
                  {label}
                </dt>
                <dd className="text-lg font-semibold">{metric}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-secondary-wh40k">
            Behind pace compares tokens spent with the most active member.
            Overcapped counts tokens lost while the balance was full at 3/3.
          </p>
          {burnSummary.topBurnedPlayers.length ? (
            <div>
              <h3 className="text-sm font-semibold">Most Impacted Players</h3>
              <ul className="divide-y divide-(--card-border)">
                {burnSummary.topBurnedPlayers.map((player, index) => (
                  <li
                    key={[player.displayName, index].join(':')}
                    className="grid min-w-0 gap-2 py-2 sm:grid-cols-[1fr_2fr] sm:items-center"
                  >
                    <p className="text-sm font-semibold wrap-anywhere">
                      {player.displayName}
                    </p>
                    <dl className="grid grid-cols-3 gap-1 text-xs text-secondary-wh40k tabular-nums">
                      <div>
                        <dt>Behind pace</dt>
                        <dd className="text-sm font-semibold text-primary-wh40k">
                          {formatNumber(player.burnedTokens)}
                        </dd>
                      </div>
                      <div>
                        <dt>Overcapped</dt>
                        <dd className="text-sm font-semibold text-primary-wh40k">
                          {formatNumber(player.overcappedTokens)}
                        </dd>
                      </div>
                      <div>
                        <dt>Over cap</dt>
                        <dd className="text-sm font-semibold text-primary-wh40k">
                          {formatOverCap(player.timeOverCapSeconds)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
