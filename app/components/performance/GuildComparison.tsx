'use client'

import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import type { GuildVsClusterBossRow } from '@/app/lib/calculations/experimental/guild-vs-cluster'
import { formatNumber } from '@/app/lib/utils/number-format'
import { signed } from './performance-display'

function value(input: unknown) {
  if (input == null || input === '') return null
  const n = Number(input)
  return Number.isFinite(n) ? n : null
}

function prepare(row: GuildVsClusterBossRow) {
  const guild = value(row.guild_avg_damage),
    cluster = value(row.cluster_avg_damage)
  const score =
    guild != null && cluster != null && cluster > 0
      ? value(row.vs_cluster_percent)
      : null
  const tier =
    row.rarity && row.set != null
      ? getBossLevelFromSetAndRarity(row.set, row.rarity)
      : null
  return {
    guild,
    cluster,
    score,
    tier,
    raw: row.boss_name,
    prime: row.encounter_type === 'Prime'
  }
}

interface Props {
  selectedGuild: string
  data: GuildVsClusterBossRow[]
}

export function GuildComparison({ selectedGuild, data }: Props) {
  const guildLabel = useGuildDisplayLabel(selectedGuild)
  const rows = data.map(prepare)
  if (!rows.length) return null
  const extent = Math.max(10, ...rows.map((row) => Math.abs(row.score ?? 0)))
  const groups = [
    { name: 'Bosses', items: rows.filter((row) => !row.prime) },
    { name: 'Primes', items: rows.filter((row) => row.prime) }
  ].filter((group) => group.items.length > 0)
  return (
    <section className="@container space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k">
      <header>
        <h2 className="text-lg font-semibold wrap-anywhere">
          {guildLabel} vs cluster
        </h2>
        <p className="text-sm text-secondary-wh40k">
          Average damage per battle. Bars to the right beat the cluster average.
        </p>
      </header>
      <div
        className={
          groups.length === 2
            ? 'grid min-w-0 gap-(--kit-gap) @3xl:grid-cols-2'
            : ''
        }
      >
        {groups.map((group) => (
          <div key={group.name} className="min-w-0">
            <h3 className="border-b border-(--card-border) pb-1 text-sm font-semibold">
              {group.name}
            </h3>
            <ul className="divide-y divide-(--card-border)">
              {group.items.map(
                ({ score, guild, cluster, raw, tier, prime }, index) => (
                  <li
                    key={[raw, tier, index].join(':')}
                    className="flex min-w-0 items-center gap-2 py-2"
                  >
                    <span aria-hidden className="shrink-0">
                      <BossPortrait
                        bossName={raw}
                        size="small"
                        variant="thumbnail"
                      />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1 tabular-nums">
                      <div className="flex min-w-0 items-baseline justify-between gap-2 text-sm">
                        <p className="min-w-0 font-semibold wrap-anywhere">
                          {tier && (
                            <span className="mr-1 text-xs text-secondary-wh40k">
                              {tier}
                            </span>
                          )}
                          {prime ? raw : getBossDisplayName(raw)}
                        </p>
                        <strong className="shrink-0">
                          {score == null ? '—' : signed(score)}
                        </strong>
                      </div>
                      <div
                        aria-hidden
                        className="relative h-1.5 rounded-full bg-(--hover-bg)"
                      >
                        {score != null && (
                          <span
                            className={
                              'absolute h-full rounded-full ' +
                              (score < 0
                                ? 'right-1/2 bg-orange-500'
                                : 'left-1/2 bg-(--accent)')
                            }
                            style={{
                              width: (50 * Math.abs(score)) / extent + '%'
                            }}
                          />
                        )}
                        <span className="absolute -top-0.5 left-1/2 h-2.5 w-px bg-(--text-secondary)" />
                      </div>
                      <div className="flex flex-wrap gap-x-3 text-xs text-secondary-wh40k">
                        <span>
                          Guild{' '}
                          {guild == null
                            ? '—'
                            : formatNumber(Math.round(guild))}
                        </span>
                        <span>
                          Cluster{' '}
                          {cluster == null || cluster <= 0
                            ? '—'
                            : formatNumber(Math.round(cluster))}
                        </span>
                      </div>
                    </div>
                  </li>
                )
              )}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
