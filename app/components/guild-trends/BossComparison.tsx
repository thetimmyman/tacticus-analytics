import { EmptyState, Panel } from '@tacticus/ui-kit'
import { BossLink } from '@/app/components/ui/BossLink'
import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import type { GuildVsClusterBossRow as Boss } from '@/app/lib/calculations/experimental/guild-vs-cluster'
import { signedNumber } from './guild-measures'

function baseline(row: Boss) {
  return row.cluster_avg_damage != null &&
    row.cluster_avg_damage > 0 &&
    row.guild_avg_damage != null &&
    Number.isFinite(row.vs_cluster_percent)
    ? row.vs_cluster_percent
    : null
}
function average(value: number | null) {
  return value == null ? '—' : Math.round(value).toLocaleString('en-US')
}

export function BossComparison({
  data,
  season
}: {
  data: Boss[]
  season: string
}) {
  const rows = data
    .filter((row) => row.encounter_type === 'Boss')
    .map((row) => ({ row, change: baseline(row) }))
    .sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity))
  if (!rows.length)
    return (
      <EmptyState title="No boss comparisons">
        No Legendary or Mythic main boss hits for Season {season}.
      </EmptyState>
    )
  const max = Math.max(1, ...rows.map(({ change }) => Math.abs(change ?? 0)))
  return (
    <Panel
      title="Damage per hit"
      headingLevel={2}
      meta={'S' + season + ' · Legendary and Mythic main bosses'}
      flush
      footer="The center line marks the cluster average. Partial-health finishes are excluded."
    >
      <ol className="divide-y divide-(--card-border) tabular-nums">
        {rows.map(({ row, change }) => {
          const level = getBossLevelFromSetAndRarity(row.set, row.rarity ?? '')
          return (
            <li
              key={[row.boss_name, level].join(':')}
              className="grid min-w-0 items-center gap-x-4 gap-y-2 px-(--kit-pad) py-2.5 text-sm hover:bg-(--hover-bg) sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(12rem,0.85fr)]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 text-xs font-semibold text-secondary-wh40k">
                  {level}
                </span>
                <BossLink
                  bossName={row.boss_name}
                  season={season}
                  showPortrait
                  portraitSize="medium"
                  portraitVariant="portrait"
                  className="min-h-11 min-w-0 font-semibold wrap-anywhere"
                />
              </div>
              <div className="flex items-center justify-end gap-2 sm:row-span-2 lg:row-span-1">
                {change !== null ? (
                  <>
                    <div
                      aria-hidden
                      className="relative h-2 flex-1 rounded-full bg-(--hover-bg)"
                    >
                      <span className="absolute top-1/2 left-1/2 h-5 w-px -translate-y-1/2 bg-(--text-secondary)" />
                      <span
                        className={
                          'absolute inset-y-0 rounded-full ' +
                          (change < 0
                            ? 'right-1/2 bg-orange-500'
                            : 'left-1/2 bg-(--text-accent)')
                        }
                        style={{ width: (50 * Math.abs(change)) / max + '%' }}
                      />
                    </div>
                    <strong className="w-16 text-right">
                      {signedNumber(change)}%
                    </strong>
                  </>
                ) : (
                  <span className="text-sm text-secondary-wh40k">
                    No baseline
                  </span>
                )}
              </div>
              <dl className="flex justify-between gap-3 text-sm sm:flex-wrap lg:justify-end">
                {(['Guild', 'Cluster'] as const).map((label) => (
                  <div
                    key={label}
                    className="flex flex-wrap items-baseline gap-x-1.5 lg:block lg:text-right"
                  >
                    <dt className="text-xs text-secondary-wh40k">{label}</dt>
                    <dd className="font-semibold">
                      {average(
                        label === 'Guild'
                          ? row.guild_avg_damage
                          : row.cluster_avg_damage || null
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
