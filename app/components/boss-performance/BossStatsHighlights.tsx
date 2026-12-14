'use client'

import { Panel } from '@tacticus/ui-kit'
import { formatDamage, formatPercentage } from '@tacticus/app-core/formatters'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { useBossPerformanceOverview } from './hooks/useBossPerformanceData'

const count = new Intl.NumberFormat('en-US')

export function BossStatsHighlights() {
  const { topStats, playerBossStats, selectedSeason, selectedGuild } =
    useBossPerformanceOverview()
  const { totalBossTokens: main, totalPrimeTokens: primes } = topStats
  const spent = main + primes
  const records = [
    {
      label: 'Leading total',
      damage: topStats.topTotalDamage,
      name: topStats.topTotalDamagePlayer,
      tied: playerBossStats.filter(
        (item) => item.totalDamage === topStats.topTotalDamage
      ).length
    },
    {
      label: 'Strongest hit',
      damage: topStats.biggestHit,
      name: topStats.biggestHitPlayer,
      tied: playerBossStats.filter(
        (item) => item.maxHit === topStats.biggestHit
      ).length
    }
  ]
  return (
    <Panel flush as="div">
      <dl
        aria-label="Stage highlights"
        className="grid grid-cols-2 text-primary-wh40k md:grid-cols-4 [&>div]:min-w-0 [&>div]:px-(--kit-pad) [&>div]:py-2 [&>div:nth-child(even)]:border-l md:[&>div+div]:border-l [&>div]:border-(--card-border)"
      >
        {records.map(({ label, damage, name, tied }) => (
          <div key={label}>
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {label}
            </dt>
            <dd className="mt-0.5 text-lg font-bold tracking-tight tabular-nums sm:text-xl">
              {damage > 0 ? formatDamage(damage) : '—'}
            </dd>
            <dd className="text-xs wrap-anywhere text-secondary-wh40k">
              {!damage ? (
                'No scored hits'
              ) : tied > 1 ? (
                tied + ' players tied'
              ) : name ? (
                <PlayerLink
                  playerName={name}
                  season={selectedSeason}
                  guild={selectedGuild}
                  className="inline-flex max-w-full items-center wrap-anywhere [&:is(a)]:-my-1.5 [&:is(a)]:min-h-11 [&:is(a)]:min-w-11 [&:is(a)]:underline [&:is(a)]:underline-offset-2"
                />
              ) : (
                'Unnamed player'
              )}
            </dd>
          </div>
        ))}
        {[
          { label: 'Main tokens', value: main },
          { label: 'Prime tokens', value: primes }
        ].map(({ label, value }) => (
          <div key={label} className="max-md:border-t">
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {label}
            </dt>
            <dd className="mt-0.5 text-lg font-bold tracking-tight tabular-nums sm:text-xl">
              {count.format(value)}
            </dd>
            <dd className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums text-secondary-wh40k">
              <span>
                {formatPercentage(spent ? value / spent : 0)} of{' '}
                {count.format(spent)}
              </span>
              <span
                aria-hidden
                className="h-1.5 min-w-6 grow overflow-hidden rounded-full border border-(--card-border) bg-(--surface-well)"
              >
                <span
                  className="block h-full rounded-full bg-(--accent)"
                  style={{ width: spent ? (100 * value) / spent + '%' : 0 }}
                />
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
