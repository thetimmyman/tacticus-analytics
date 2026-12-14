'use client'

import { Fragment, useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  formatDamage,
  formatPercentageDiff
} from '@tacticus/app-core/formatters'
import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { BossLink } from '@/app/components/ui/BossLink'
import type { BossStatDetail } from '../types'
import { VS_GUILD_NA } from '../hooks/useGuildComparisonOverlay'
import { type PlayerLaps, targetName } from './report-laps'
import { precise } from '../report-values'
import { LapBreakdown } from './LapBreakdown'

interface BossPerformanceTableProps {
  title: string
  entries: [string, BossStatDetail][]
  laps: PlayerLaps
  hasValidCluster: boolean
  guildLabel: string
  showHomeRank?: boolean
  season?: string
  primes?: boolean
  failed: boolean
  pending: boolean
}

function Standing({
  value,
  rank,
  total,
  showHomeRank,
  label
}: {
  value: number
  rank?: number
  total?: number
  showHomeRank?: boolean
  label: string
}) {
  const known = Number.isFinite(value) && value !== VS_GUILD_NA
  return (
    <div className="min-w-0">
      <div className="text-xs text-secondary-wh40k wrap-anywhere lg:hidden">
        {label}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 group-[.text-right]:justify-end lg:block">
        <span
          className={
            !known || !value
              ? 'text-secondary-wh40k'
              : value > 0
                ? 'text-(--success)'
                : 'text-(--danger)'
          }
        >
          {known ? formatPercentageDiff(value, 1) : '—'}
        </span>
        {!!rank && rank > 0 && !!total && (
          <span className="text-xs text-secondary-wh40k lg:block">
            {showHomeRank && 'Home guild rank '}#{rank} of {total}
          </span>
        )}
      </div>
    </div>
  )
}

export function BossPerformanceTable({
  title,
  entries,
  laps,
  hasValidCluster,
  guildLabel,
  showHomeRank,
  season,
  primes = false,
  failed,
  pending
}: BossPerformanceTableProps) {
  const uid = useId()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  if (!entries.length) return null
  function toggle(key: string) {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  // Switching the comparison guild can change which finishes qualify for
  // a score. It must never change battle totals or per-token averages.
  const ordered = entries
    .map(([key, stats]) => {
      const damage = stats.totalDamageWithSweeps ?? stats.damage
      const tokens = stats.totalTokens ?? stats.tokens
      const perToken =
        tokens > 0 ? (stats.avgDamageWithSweeps ?? damage / tokens) : null
      return { key, stats, damage, tokens, perToken }
    })
    .sort((a, b) => b.damage - a.damage)
  const header = [
    'Target',
    'Score',
    'Damage',
    'Avg/token',
    'Tokens',
    guildLabel,
    ...(hasValidCluster ? ['vs Cluster'] : []),
    'Laps'
  ]
  return (
    <section className="min-w-0 space-y-2">
      <h3 className="text-base font-semibold text-primary-wh40k">{title}</h3>
      <p className="text-xs text-secondary-wh40k">
        Totals include sweeps and failed attacks. Scores use qualifying hits.
      </p>
      <div className="min-w-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)">
        <table
          aria-label={title + ' results'}
          className="block w-full text-left text-sm tabular-nums lg:table lg:table-fixed"
        >
          <thead className="sr-only lg:not-sr-only">
            <tr className="border-b border-(--card-border) bg-(--surface-well) text-right font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {header.map((name, index) => (
                <th
                  key={index}
                  scope="col"
                  className="px-2 py-2.5 font-semibold wrap-anywhere first:w-[24%] first:pl-3 first:text-left last:w-16 last:text-center"
                >
                  {index === 0 && primes ? 'Prime' : name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="grid min-w-0 grid-cols-1 items-start gap-(--kit-gap) sm:grid-cols-2 lg:table-row-group">
            {ordered.map(({ key, stats, damage, tokens, perToken }, index) => {
              const raw = targetName(key)
              const name = getBossDisplayName(raw)
              const level = getBossLevelFromSetAndRarity(
                stats.set ?? 0,
                stats.rarity ?? 'Legendary'
              )
              const open = expanded.has(key)
              const detailsId = uid + '-target-' + index
              const score =
                stats.vsGuildAvg === VS_GUILD_NA ||
                !Number.isFinite(stats.vsGuildAvg)
                  ? null
                  : 1 + stats.vsGuildAvg / 100
              const records = open
                ? laps.targetHistory(level + ' ' + raw, primes)
                : []
              return (
                <Fragment key={key}>
                  <tr
                    className={`grid min-w-0 cursor-pointer grid-cols-6 items-center gap-x-2 gap-y-2.5 rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5 text-primary-wh40k transition-colors hover:bg-(--hover-bg) lg:table-row lg:rounded-none lg:border-x-0 lg:border-b-0 lg:text-right lg:[&>td]:px-2 lg:[&>td]:py-2 ${open ? 'max-lg:rounded-b-none max-lg:border-b-0 sm:col-span-2' : ''}`}
                    onClick={(event) => {
                      if (!(event.target as Element).closest('a,button'))
                        toggle(key)
                    }}
                  >
                    <th
                      scope="row"
                      className="col-span-4 min-w-0 text-left lg:py-2 lg:pl-3"
                    >
                      <BossLink
                        bossName={raw}
                        season={season}
                        showPortrait
                        className="inline-flex min-h-11 max-w-full items-center rounded-lg"
                      >
                        <span className="block min-w-0 font-semibold leading-snug wrap-anywhere">
                          <span className="block text-xs font-medium text-secondary-wh40k">
                            {level}
                            {primes ? ' · Prime' : ''}
                          </span>
                          <span>{name}</span>
                        </span>
                      </BossLink>
                    </th>
                    <td className="col-span-2 text-right">
                      <span className="block text-xs text-secondary-wh40k lg:hidden">
                        Score
                      </span>
                      <strong
                        className={`text-lg font-bold tracking-tight ${score == null || score === 1 ? 'text-primary-wh40k' : score > 1 ? 'text-(--success)' : 'text-(--danger)'}`}
                      >
                        {score == null ? '—' : score.toFixed(2)}
                      </strong>
                    </td>
                    <td
                      className="col-span-2 min-w-0 font-semibold"
                      title={precise(damage)}
                    >
                      <span className="block text-xs font-normal text-secondary-wh40k lg:hidden">
                        Damage
                      </span>
                      {formatDamage(damage)}
                    </td>
                    <td
                      className="col-span-2 min-w-0"
                      title={precise(perToken)}
                    >
                      <span className="block text-xs text-secondary-wh40k lg:hidden">
                        Avg/token
                      </span>
                      {perToken == null ? '—' : formatDamage(perToken)}
                    </td>
                    <td className="col-span-2 text-right">
                      <span className="block text-xs text-secondary-wh40k lg:hidden">
                        Tokens
                      </span>
                      {tokens}
                    </td>
                    <td className="col-span-3 min-w-0">
                      <Standing
                        value={stats.vsGuildAvg}
                        rank={stats.guildRank}
                        showHomeRank={showHomeRank}
                        total={stats.totalPlayersOnBossGuild}
                        label={guildLabel}
                      />
                    </td>
                    {hasValidCluster && (
                      <td className="group col-span-3 min-w-0 text-right">
                        <Standing
                          value={stats.vsClusterAvg}
                          rank={stats.clusterRank}
                          total={stats.totalPlayersOnBoss}
                          label="vs Cluster"
                        />
                      </td>
                    )}
                    <td className="col-span-full flex flex-wrap items-center justify-between gap-x-2 border-t border-(--card-border) lg:table-cell lg:border-t-0 lg:text-center">
                      <span className="text-xs text-secondary-wh40k lg:hidden">
                        {stats.sweeps} sweeps · {stats.oneShots} one-shots
                      </span>
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={open ? detailsId : undefined}
                        aria-label={
                          'Lap details for ' +
                          level +
                          ' ' +
                          name +
                          (primes ? ' prime' : '')
                        }
                        onClick={() => toggle(key)}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold hover:bg-(--hover-bg) aria-expanded:bg-(--hover-bg)"
                      >
                        <span className="lg:hidden">Lap details</span>
                        <ChevronDown
                          aria-hidden
                          size={17}
                          className={open ? 'rotate-180' : ''}
                        />
                      </button>
                    </td>
                  </tr>
                  {open && (
                    <tr className="col-span-full -mt-(--kit-gap) block min-w-0 rounded-b-xl border border-t-0 border-(--card-border) bg-[color-mix(in_srgb,var(--accent)_5%,var(--card-bg))] lg:table-row lg:border-0">
                      <td
                        colSpan={header.length}
                        id={detailsId}
                        className="block min-w-0 p-0 lg:table-cell"
                      >
                        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-(--card-border) px-3 py-2 text-xs text-secondary-wh40k">
                          <span>
                            Best hit{' '}
                            <strong className="text-primary-wh40k">
                              {precise(stats.biggestHit)}
                            </strong>
                          </span>
                          <span>
                            Sweeps{' '}
                            <strong className="text-primary-wh40k">
                              {stats.sweeps}
                            </strong>
                          </span>
                          <span>
                            One-shots{' '}
                            <strong className="text-primary-wh40k">
                              {stats.oneShots}
                            </strong>
                          </span>
                          <span>
                            Crashes{' '}
                            <strong className="text-primary-wh40k">
                              {stats.crashes}
                            </strong>
                          </span>
                        </div>
                        <LapBreakdown
                          records={records}
                          stats={stats}
                          failed={failed}
                          pending={pending}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
