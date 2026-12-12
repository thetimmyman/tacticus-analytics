import { formatPercentageDiff } from '@tacticus/app-core/formatters'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import { VS_GUILD_NA } from '../hooks/useGuildComparisonOverlay'
import type { BossStatDetail } from '../types'
import { targetName } from './report-laps'

type Targets = [string, BossStatDetail][]
const observed = (value: number) =>
  Number.isFinite(value) && value !== VS_GUILD_NA

// On one common scale a long bar has the same meaning for both audiences.
// The values alongside the bars stay readable without a hover target.
export function TargetComparison({
  bosses,
  primes,
  guildLabel,
  hasValidCluster
}: {
  bosses: Targets
  primes: Targets
  guildLabel: string
  hasValidCluster: boolean
}) {
  const rows = [
    ...bosses.map(([key, stats]) => ({ key, stats, prime: false })),
    ...primes.map(([key, stats]) => ({ key, stats, prime: true }))
  ].sort((a, b) => b.stats.damage - a.stats.damage)
  const columns = hasValidCluster
    ? 'sm:grid-cols-[1fr_1.25fr_1.25fr]'
    : 'sm:grid-cols-[1fr_2fr]'
  const scale = Math.max(
    1,
    ...rows
      .flatMap(({ stats }) => [
        stats.vsGuildAvg,
        ...(hasValidCluster ? [stats.vsClusterAvg] : [])
      ])
      .filter(observed)
      .map(Math.abs)
  )
  return (
    <section
      aria-label="Performance by target"
      className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
    >
      <h3 className="text-base font-semibold">Performance by target</h3>
      <p className="mb-3 mt-1 text-xs text-secondary-wh40k">
        The center line marks the average. Score 1.00 matches the selected
        guild’s average.
      </p>
      <div
        className={
          'hidden gap-x-4 pb-2 text-xs font-medium text-secondary-wh40k sm:grid ' +
          columns
        }
      >
        <span>Target</span>
        <span className="wrap-anywhere">{guildLabel}</span>
        {hasValidCluster && <span>vs Cluster</span>}
      </div>
      <ol>
        {rows.map(({ key, stats, prime }) => (
          <li
            key={(prime ? 'prime' : 'boss') + key}
            className={
              'grid min-w-0 items-center gap-x-4 gap-y-1.5 border-t border-(--card-border) py-2 text-sm ' +
              columns
            }
          >
            <span className="min-w-0 font-medium wrap-anywhere">
              <span className="mr-1.5 text-xs text-secondary-wh40k">
                {getBossLevelFromSetAndRarity(
                  stats.set ?? 0,
                  stats.rarity ?? 'Legendary'
                )}
                {prime ? ' · Prime' : ''}
              </span>
              {getBossDisplayName(targetName(key))}
            </span>
            <Meter value={stats.vsGuildAvg} label={guildLabel} scale={scale} />
            {hasValidCluster && (
              <Meter
                value={stats.vsClusterAvg}
                label="vs Cluster"
                scale={scale}
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Meter({
  value,
  label,
  scale
}: {
  value: number
  label: string
  scale: number
}) {
  const valid = observed(value)
  const tone =
    value < 0
      ? 'text-(--danger)'
      : value > 0
        ? 'text-(--success)'
        : 'text-primary-wh40k'
  const width = valid ? (Math.abs(value) * 50) / scale : 0
  return (
    <div className="flex min-w-0 items-center gap-2 text-xs">
      <span className="w-24 shrink-0 text-secondary-wh40k wrap-anywhere sm:sr-only">
        {label}
      </span>
      <div
        aria-hidden
        className="relative h-2 flex-1 rounded-full bg-(--hover-bg)"
      >
        <div className="absolute -inset-y-1 left-1/2 w-px bg-(--text-secondary)" />
        {valid && (
          <div
            className={'absolute inset-y-0 rounded-sm bg-current ' + tone}
            style={{
              width: width + '%',
              left: (value < 0 ? 50 - width : 50) + '%'
            }}
          />
        )}
      </div>
      <span
        className={
          'min-w-14 text-right font-semibold tabular-nums ' +
          (valid ? tone : 'text-secondary-wh40k')
        }
      >
        {valid ? (
          formatPercentageDiff(value, 1)
        ) : (
          <>
            <span aria-hidden>—</span>
            <span className="sr-only">No comparison</span>
          </>
        )}
      </span>
    </div>
  )
}
