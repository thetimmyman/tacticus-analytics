'use client'

import { ArrowUpRight } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { BoxWhiskerPlot } from './BoxWhiskerPlot'
import { useBossPerformanceOverview } from './hooks/useBossPerformanceData'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function BossDamageDistributions({
  rankings
}: {
  rankings: (prime?: string) => void
}) {
  const { displayBossName, mainDamageDistribution, primeDamageDistributions } =
    useBossPerformanceOverview()
  const rows = [
    ...(mainDamageDistribution
      ? [{ stats: mainDamageDistribution, name: displayBossName, prime: false }]
      : []),
    ...primeDamageDistributions.map((stats) => ({
      stats,
      name: stats.name,
      prime: true
    }))
  ]
  if (!rows.length) return null
  const ceiling = Math.max(...rows.map((item) => item.stats.max))
  return (
    <Panel
      title="Damage distribution"
      meta={
        'Shared scale from 0 to ' +
        number.format(ceiling) +
        '. The box spans the middle half of hits. The vertical mark shows the median.'
      }
    >
      <div className="divide-y divide-(--card-border)">
        {rows.map(({ stats, name, prime }) => (
          <div
            key={Number(prime) + '-' + name}
            className="grid min-w-0 grid-cols-1 gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(9rem,14rem)_minmax(0,1fr)] lg:items-center lg:gap-5"
          >
            <button
              type="button"
              onClick={() => rankings(prime ? name : undefined)}
              className="flex min-h-12 min-w-0 items-center gap-2 rounded-lg text-left hover:bg-(--hover-bg)"
            >
              <span aria-hidden className="shrink-0">
                <BossPortrait
                  bossName={name}
                  size="small"
                  lazy={false}
                  variant="portrait"
                />
              </span>
              <span className="min-w-0 grow">
                <span className="block text-sm font-semibold wrap-anywhere text-primary-wh40k">
                  {name}
                </span>
                <span className="block text-xs text-secondary-wh40k">
                  {prime ? 'Prime' : 'Main'} · {number.format(stats.sampleSize)}{' '}
                  {stats.sampleSize === 1 ? 'hit' : 'hits'}
                </span>
              </span>
              <span className="sr-only">Open rankings</span>
              <ArrowUpRight
                className="mr-1 size-4 shrink-0 text-(--accent)"
                aria-hidden
              />
            </button>
            <BoxWhiskerPlot stats={stats} ceiling={ceiling} />
          </div>
        ))}
      </div>
    </Panel>
  )
}
