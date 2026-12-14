'use client'

import { Fragment } from 'react'
import { targetNameFromKey } from '../utils/normalization'
import { VS_GUILD_NA } from '@/app/components/playerstats/hooks/useGuildComparisonOverlay'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  formatDamage,
  formatNumber,
  formatPercentageDiff
} from '@tacticus/app-core/formatters'
import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import type { PlayerDamageByBossLoopResult } from '@/app/lib/data/dashboard-calculations'
import type { BossStatDetail } from '@/app/components/playerstats/types'
import { TrendBadge } from '@/app/components/ui/TrendBadge'
import { formatDuration } from './format-duration'

type BossLoopDetail = PlayerDamageByBossLoopResult['detailedData'][number] & {
  trend: 'improving' | 'declining' | 'stable'
  durationMinutes: number | null
}

interface BossPerformanceTableProps {
  title: string
  entries: [string, BossStatDetail][]
  expandedBosses: Set<string>
  toggleBossExpanded: (bossKey: string) => void
  getLoopDetailsForBoss: (bossName: string, level: string) => BossLoopDetail[]
  hasValidCluster: boolean
  guildLabel: string
  guildRankTitle: string
}

export function BossPerformanceTable({
  title,
  entries,
  expandedBosses,
  toggleBossExpanded,
  getLoopDetailsForBoss,
  hasValidCluster,
  guildLabel,
  guildRankTitle
}: BossPerformanceTableProps) {
  if (entries.length === 0) return null

  // The comparison can admit different finishes for each guild. Battle
  // totals and damage per token must stay the same when the guild changes.
  const sortedEntries = entries
    .map(([name, stats]) => {
      const damage = stats.totalDamageWithSweeps ?? stats.damage
      const tokens = stats.totalTokens ?? stats.tokens
      const perToken =
        tokens > 0
          ? formatNumber(stats.avgDamageWithSweeps ?? damage / tokens)
          : '—'
      return { name, stats, damage, tokens, perToken }
    })
    .sort((a, b) => b.damage - a.damage)

  const guildRankLabel = (stats: BossStatDetail) =>
    stats.guildRank && stats.guildRank > 0 && stats.totalPlayersOnBossGuild
      ? `#${stats.guildRank}/${stats.totalPlayersOnBossGuild}`
      : '--'

  const clusterRankLabel = (stats: BossStatDetail) =>
    stats.clusterRank && stats.clusterRank > 0 && stats.totalPlayersOnBoss
      ? `#${stats.clusterRank}/${stats.totalPlayersOnBoss}`
      : '--'

  const renderCards = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:hidden">
      {sortedEntries.map((row) => {
        const { name, stats, damage, tokens, perToken } = row
        const displayName = targetNameFromKey(name)
        const guildRank = guildRankLabel(stats)
        const clusterRank = clusterRankLabel(stats)
        return (
          <div
            key={name}
            className="bg-(--card-bg) border border-(--card-border) rounded-lg p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-secondary-wh40k">
                  {getBossLevelFromSetAndRarity(
                    stats.set || 0,
                    stats.rarity || 'Legendary'
                  )}
                </div>
                <div className="text-sm font-semibold text-primary-wh40k">
                  {displayName}
                </div>
              </div>
              {guildRank !== '--' || clusterRank !== '--' ? (
                <div className="text-right">
                  <div className="text-xs text-secondary-wh40k uppercase tracking-wide">
                    {clusterRank !== '--' ? 'Cluster Rank' : guildRankTitle}
                  </div>
                  <div className="text-sm font-semibold text-(--primary)">
                    {clusterRank !== '--' ? clusterRank : guildRank}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <div className="text-xs text-secondary-wh40k">Damage</div>
                <div className="text-primary-wh40k">{formatDamage(damage)}</div>
              </div>
              <div>
                <div className="text-xs text-secondary-wh40k">Avg/token</div>
                <div className="text-primary-wh40k">{perToken}</div>
              </div>
              <div>
                <div className="text-xs text-secondary-wh40k">Tokens</div>
                <div className="text-primary-wh40k">{formatNumber(tokens)}</div>
              </div>
              <div>
                <div className="text-xs text-secondary-wh40k">Sweeps</div>
                <div className="text-primary-wh40k">
                  {formatNumber(stats.sweeps ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-xs text-secondary-wh40k">Score</div>
                <div
                  className={
                    stats.vsGuildAvg === VS_GUILD_NA
                      ? 'text-secondary-wh40k'
                      : (stats.vsGuildAvg ?? 0) >= 0
                        ? 'text-green-400'
                        : 'text-red-400'
                  }
                >
                  {stats.vsGuildAvg === VS_GUILD_NA
                    ? '—'
                    : (1 + (stats.vsGuildAvg ?? 0) / 100).toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-xs text-secondary-wh40k">{guildLabel}</div>
                <div
                  className={
                    stats.vsGuildAvg === VS_GUILD_NA
                      ? 'text-secondary-wh40k'
                      : stats.vsGuildAvg >= 0
                        ? 'text-green-400'
                        : 'text-red-400'
                  }
                >
                  {stats.vsGuildAvg === VS_GUILD_NA
                    ? 'N/A'
                    : formatPercentageDiff(stats.vsGuildAvg ?? 0, 0)}
                </div>
              </div>
              <div>
                <div className="text-xs text-secondary-wh40k">
                  {guildRankTitle}
                </div>
                <div className="text-primary-wh40k">{guildRank}</div>
              </div>
              {hasValidCluster && (
                <div>
                  <div className="text-xs text-secondary-wh40k">vs Cluster</div>
                  <div
                    className={
                      stats.vsClusterAvg === VS_GUILD_NA
                        ? 'text-secondary-wh40k'
                        : stats.vsClusterAvg >= 0
                          ? 'text-green-400'
                          : 'text-red-400'
                    }
                  >
                    {stats.vsClusterAvg === VS_GUILD_NA
                      ? 'N/A'
                      : formatPercentageDiff(stats.vsClusterAvg, 0)}
                  </div>
                </div>
              )}
              {hasValidCluster && (
                <div>
                  <div className="text-xs text-secondary-wh40k">
                    Cluster Rank
                  </div>
                  <div className="text-primary-wh40k">{clusterRank}</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-secondary-wh40k">
              <div>
                One-Shots:{' '}
                <span className="text-primary-wh40k">
                  {formatNumber(stats.oneShots ?? 0)}
                </span>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )

  const colSpan = 10 + (hasValidCluster ? 2 : 0) + 1 // base cols (incl Score) + cluster cols + expand col

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-primary-wh40k">{title}</h3>
      <p className="text-xs text-secondary-wh40k">
        Totals include sweeps and failed attacks. Scores use qualifying hits.
      </p>
      <div className="hidden lg:block">
        <div className="overflow-x-auto border border-(--card-border) rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-(--card-bg)">
              <tr className="text-left text-xs uppercase tracking-wide text-secondary-wh40k">
                <th className="px-2 py-2 w-8"></th>
                <th className="px-4 py-2">Boss</th>
                <th className="px-4 py-2">Level</th>
                <th className="px-4 py-2 text-right">Damage</th>
                <th className="px-4 py-2 text-right">Avg/token</th>
                <th className="px-4 py-2 text-right">Tokens</th>
                <th className="px-4 py-2 text-right">Sweeps</th>
                <th className="px-4 py-2 text-right">One-Shots</th>
                <th
                  className="px-4 py-2 text-right"
                  title={`Token-equivalent score. 1.00 = ${guildLabel.replace('vs ', '')} average; >1 over-, <1 under-performing.`}
                >
                  Score
                </th>
                <th className="px-4 py-2 text-right">{guildLabel}</th>
                <th className="px-4 py-2 text-right">{guildRankTitle}</th>
                {hasValidCluster && (
                  <th className="px-4 py-2 text-right">vs Cluster</th>
                )}
                {hasValidCluster && (
                  <th className="px-4 py-2 text-right">Cluster Rank</th>
                )}
              </tr>
            </thead>
            <tbody>
              {sortedEntries.map((row) => {
                const { name, stats, damage, tokens, perToken } = row
                const displayName = targetNameFromKey(name)
                const level = getBossLevelFromSetAndRarity(
                  stats.set || 0,
                  stats.rarity || 'Legendary'
                )
                const guildRank = guildRankLabel(stats)
                const clusterRank = clusterRankLabel(stats)
                const bossKey = `${level} ${displayName}`
                const isExpanded = expandedBosses.has(bossKey)
                const loopDetails = isExpanded
                  ? getLoopDetailsForBoss(displayName, level)
                  : []

                return (
                  <Fragment key={name}>
                    <tr
                      className="border-t border-card-border/60 cursor-pointer hover:bg-card/50 transition-colors"
                      onClick={() => toggleBossExpanded(bossKey)}
                    >
                      <td className="px-2 py-2 text-secondary-wh40k">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>
                      <td className="px-4 py-2 text-primary-wh40k">
                        {displayName}
                      </td>
                      <td className="px-4 py-2 text-secondary-wh40k">
                        {level}
                      </td>
                      <td className="px-4 py-2 text-right text-primary-wh40k">
                        {formatDamage(damage)}
                      </td>
                      <td className="px-4 py-2 text-right text-primary-wh40k">
                        {perToken}
                      </td>
                      <td className="px-4 py-2 text-right text-primary-wh40k">
                        {formatNumber(tokens)}
                      </td>
                      <td className="px-4 py-2 text-right text-primary-wh40k">
                        {formatNumber(stats.sweeps ?? 0)}
                      </td>
                      <td className="px-4 py-2 text-right text-primary-wh40k">
                        {formatNumber(stats.oneShots ?? 0)}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono ${
                          stats.vsGuildAvg === VS_GUILD_NA
                            ? 'text-secondary-wh40k'
                            : (stats.vsGuildAvg ?? 0) >= 0
                              ? 'text-green-400'
                              : 'text-red-400'
                        }`}
                        title={`Token-equivalent score. 1.00 = ${guildLabel.replace('vs ', '')} average.`}
                      >
                        {stats.vsGuildAvg === VS_GUILD_NA
                          ? '—'
                          : (1 + (stats.vsGuildAvg ?? 0) / 100).toFixed(2)}
                      </td>
                      <td
                        className={`px-4 py-2 text-right ${stats.vsGuildAvg === VS_GUILD_NA ? 'text-secondary-wh40k' : stats.vsGuildAvg >= 0 ? 'text-green-400' : 'text-red-400'}`}
                      >
                        {stats.vsGuildAvg === VS_GUILD_NA
                          ? 'N/A'
                          : formatPercentageDiff(stats.vsGuildAvg ?? 0, 0)}
                      </td>
                      <td className="px-4 py-2 text-right text-primary-wh40k">
                        {guildRank}
                      </td>
                      {hasValidCluster && (
                        <td
                          className={`px-4 py-2 text-right ${stats.vsClusterAvg === VS_GUILD_NA ? 'text-secondary-wh40k' : stats.vsClusterAvg >= 0 ? 'text-green-400' : 'text-red-400'}`}
                        >
                          {stats.vsClusterAvg === VS_GUILD_NA
                            ? 'N/A'
                            : formatPercentageDiff(stats.vsClusterAvg, 0)}
                        </td>
                      )}
                      {hasValidCluster && (
                        <td className="px-4 py-2 text-right text-primary-wh40k">
                          {clusterRank}
                        </td>
                      )}
                    </tr>
                    {isExpanded && loopDetails.length > 0 && (
                      <tr key={`${name}-details`}>
                        <td colSpan={colSpan} className="p-0">
                          <div className="bg-card/30 px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-200">
                            <table className="w-full text-xs border-collapse">
                              <thead className="text-secondary-wh40k uppercase bg-card/50">
                                <tr>
                                  <th className="px-3 py-2 text-left">Loop</th>
                                  <th className="px-3 py-2 text-right">
                                    Max Hit
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    Avg Hit
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    Eff Avg
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    Total Dmg
                                  </th>
                                  <th className="px-3 py-2 text-right">Hits</th>
                                  <th className="px-3 py-2 text-right">
                                    Sweeps
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    1-Shots
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    Duration
                                  </th>
                                  <th
                                    className="px-3 py-2 text-right"
                                    title="Token-equivalent score for this loop. Compares the player's loop avg damage to the season-baseline guild avg damage on this boss."
                                  >
                                    Score
                                  </th>
                                  <th className="px-3 py-2 text-center">
                                    Trend
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {loopDetails.map((stat) => (
                                  <tr
                                    key={`loop-${stat.loop}`}
                                    className="border-b border-card-border/30 hover:bg-[color-mix(in_srgb,var(--card-hover)_50%,transparent)] transition-colors"
                                  >
                                    <td className="px-3 py-2 font-medium">
                                      Loop {stat.loop + 1}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono">
                                      {formatNumber(stat.maxDamage)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono text-blue-400">
                                      {formatNumber(stat.avgDamage)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono text-blue-300">
                                      {stat.effAvgDamage != null
                                        ? formatNumber(stat.effAvgDamage)
                                        : '-'}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono text-yellow-400">
                                      {formatNumber(stat.totalDamage)}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                      {stat.hitCount}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                      {stat.sweepCount > 0 ? (
                                        <span className="text-orange-400 font-semibold">
                                          {stat.sweepCount}
                                        </span>
                                      ) : (
                                        <span className="text-secondary-wh40k">
                                          -
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                      {stat.oneShotCount > 0 ? (
                                        <span className="text-green-400 font-semibold">
                                          {stat.oneShotCount}
                                        </span>
                                      ) : (
                                        <span className="text-secondary-wh40k">
                                          -
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-right text-secondary-wh40k">
                                      {stat.durationMinutes
                                        ? formatDuration(
                                            stat.durationMinutes * 60
                                          )
                                        : '-'}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono">
                                      {(() => {
                                        // Loop avg damage / season guild avg, with guild_avg = avgDamage / (1 + vsGuildAvg/100).
                                        // Same metric as /player-performance.
                                        if (
                                          stats.vsGuildAvg === VS_GUILD_NA ||
                                          !Number.isFinite(stats.avgDamage) ||
                                          (stats.avgDamage ?? 0) <= 0
                                        ) {
                                          return (
                                            <span className="text-secondary-wh40k">
                                              —
                                            </span>
                                          )
                                        }
                                        const loopAvg = stat.avgDamage ?? 0
                                        const seasonGuildAvg =
                                          (stats.avgDamage ?? 0) /
                                          (1 + (stats.vsGuildAvg ?? 0) / 100)
                                        if (
                                          !Number.isFinite(seasonGuildAvg) ||
                                          seasonGuildAvg <= 0
                                        ) {
                                          return (
                                            <span className="text-secondary-wh40k">
                                              —
                                            </span>
                                          )
                                        }
                                        const loopScore =
                                          loopAvg / seasonGuildAvg
                                        if (!Number.isFinite(loopScore)) {
                                          return (
                                            <span className="text-secondary-wh40k">
                                              —
                                            </span>
                                          )
                                        }
                                        return (
                                          <span
                                            className={
                                              loopScore >= 1
                                                ? 'text-green-400'
                                                : 'text-red-400'
                                            }
                                            title={`Loop ${stat.loop + 1} damage-per-attack vs season guild baseline.`}
                                          >
                                            {loopScore.toFixed(2)}
                                          </span>
                                        )
                                      })()}
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                      <TrendBadge trend={stat.trend} />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                    {isExpanded && loopDetails.length === 0 && (
                      <tr key={`${name}-no-details`}>
                        <td colSpan={colSpan} className="p-0">
                          <div className="bg-card/30 px-4 py-3 text-xs text-secondary-wh40k text-center">
                            No loop details available for this boss
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      {renderCards}
    </div>
  )
}
