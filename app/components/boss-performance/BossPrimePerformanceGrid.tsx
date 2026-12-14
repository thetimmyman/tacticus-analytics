'use client'

import { EmptyState, Panel } from '@tacticus/ui-kit'
import { Layers3 } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { stripNonAlnumLower } from '@/app/lib/resolvers/boss-identity'
import { useBossPerformanceOverview } from './hooks/useBossPerformanceData'
import { ReportRankings } from './BossRankingsPanel'

export function BossPrimePerformanceGrid({
  primeName,
  onPrime
}: {
  primeName: string
  onPrime: (name: string) => void
}) {
  const { primeBossStats, primeStats, topStats, primeDamageDistributions } =
    useBossPerformanceOverview()
  if (!primeBossStats.length && !primeStats.length) {
    return (
      <Panel as="div" flush>
        <EmptyState title="No prime rankings" size="sm">
          {topStats.totalPrimeTokens
            ? 'There were prime attempts but no positive hits to rank. Open Battles to see them.'
            : 'No prime tokens were recorded at this level.'}
        </EmptyState>
      </Panel>
    )
  }
  const key = stripNonAlnumLower(primeName)
  const match = primeBossStats.find(
    (item) => stripNonAlnumLower(item.bossName) === key
  )
  const options = [
    { label: 'All primes', value: '' },
    ...primeBossStats.map((prime) => ({
      label: prime.bossName,
      value: prime.bossName
    }))
  ]
  return (
    <>
      <div
        role="group"
        aria-label="Prime encounter"
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]"
      >
        {options.map(({ label, value }) => {
          const current = value === (match?.bossName ?? '')
          const hits = primeDamageDistributions.find(
            (item) => item.name === value
          )?.sampleSize
          return (
            <button
              key={value}
              type="button"
              aria-pressed={current}
              onClick={() => onPrime(value)}
              className={
                'flex min-h-12 min-w-0 items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) ' +
                (current
                  ? 'border-(--accent) bg-[color-mix(in_srgb,var(--accent)_11%,var(--card-bg))] ring-1 ring-inset ring-(--accent)'
                  : 'border-(--card-border) bg-(--card-bg)')
              }
            >
              <span aria-hidden className="shrink-0">
                {value ? (
                  <BossPortrait
                    bossName={value}
                    size="small"
                    lazy={false}
                    variant="portrait"
                  />
                ) : (
                  <Layers3 className="mx-1 size-6 text-(--accent)" />
                )}
              </span>
              <span className="min-w-0 grow wrap-anywhere">{label}</span>
              <span className="text-xs tabular-nums text-secondary-wh40k">
                {!value
                  ? topStats.totalPrimeTokens +
                    (topStats.totalPrimeTokens === 1 ? ' token' : ' tokens')
                  : hits
                    ? hits + (hits === 1 ? ' hit' : ' hits')
                    : null}
              </span>
            </button>
          )
        })}
      </div>
      {key && !match && (
        <p role="status" className="text-sm text-secondary-wh40k">
          The linked prime has no ranking here. Showing all primes.
        </p>
      )}
      {match ? (
        <ReportRankings
          key={match.bossName}
          title={match.bossName + ' rankings'}
          kind="prime"
          players={match.playerStats}
        />
      ) : primeStats.length ? (
        <ReportRankings
          title="Combined prime rankings"
          kind="combined"
          players={primeStats}
        />
      ) : (
        <EmptyState title="No combined rankings">
          Choose a prime to see its players.
        </EmptyState>
      )}
    </>
  )
}
