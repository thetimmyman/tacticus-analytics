'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, MoveDownRight, MoveUpRight, Equal } from 'lucide-react'
import { Panel, SegmentedToggle } from '@tacticus/ui-kit'
import {
  type PerformanceReport,
  type TeamPerformance,
  type PerformanceTier,
  MIN_LINEUP_ATTACKS,
  MIN_BENCHMARK_ATTACKS,
  MIN_SHORTFALL,
  playerLineupKey
} from '@/app/lib/meta/performance-comparison'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { HeroMapping } from '../utils/hero-mapping'
import { AtlasLineup } from './AtlasLineup'

const whole = new Intl.NumberFormat('en-US')
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const tiers: Record<PerformanceTier, string> = {
  elite: 'Elite',
  excellent: 'Excellent',
  above_average: 'Above average',
  average: 'Average',
  below_average: 'Below average',
  needs_improvement: 'Needs improvement'
}
type Mappings = Map<string, HeroMapping>
type ComparisonFilter = 'all' | 'gaps' | 'strong'

function Average({
  isPlayer = false,
  attacks,
  damage,
  ceiling
}: {
  isPlayer?: boolean
  attacks: number
  damage: number
  ceiling: number
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-1">
        <span>
          {isPlayer ? 'Player' : 'Global'}{' '}
          <span className="text-xs text-secondary-wh40k">
            · {whole.format(attacks)} attacks
          </span>
        </span>
        <strong className="tabular-nums">{whole.format(damage)}</strong>
      </div>
      <div
        aria-hidden
        className="h-1.5 overflow-hidden rounded-full bg-(--hover-bg)"
      >
        <div
          className={
            isPlayer
              ? 'h-full rounded-full bg-(--accent)'
              : 'h-full rounded-full bg-(--text-secondary)'
          }
          style={{ width: (damage / ceiling) * 100 + '%' }}
        />
      </div>
    </div>
  )
}

function margin(row: TeamPerformance) {
  const magnitude = Math.abs(row.vs_average_pct)
  if (!magnitude) return 'Even'
  if (magnitude < 0.1)
    return (row.vs_average_pct > 0 ? 'Above' : 'Below') + ' by <0.1%'
  if (!row.is_gap && row.vs_average_pct < 0 && magnitude > MIN_SHORTFALL - 0.05)
    return 'Below by <' + MIN_SHORTFALL + '%'
  return (row.vs_average_pct < 0 ? '−' : '+') + decimal.format(magnitude) + '%'
}

function PerformanceGapCard({
  row,
  season,
  heroMappings
}: {
  row: TeamPerformance
  season: string
  heroMappings: Mappings
}) {
  const stage = row.rarity_set || [row.rarity, row.set_num].join(' ').trim()
  const boss = getBossDisplayName(row.boss_type)
  const label = row.boss_name ? getBossDisplayName(row.boss_name) : ''
  const fight = row.encounter_index
    ? 'Prime ' +
      row.encounter_index +
      (label && label !== boss ? ' · ' + label : '')
    : 'Main boss'
  const href = new URLSearchParams({ boss: row.boss_type, season })
  if (row.rarity_set) href.set('rarity', row.rarity_set)
  const ceiling = Math.max(1, row.player_avg_damage, row.meta_avg_damage)
  const delta = row.player_avg_damage - row.meta_avg_damage
  const Direction =
    row.vs_average_pct > 0
      ? MoveUpRight
      : row.vs_average_pct < 0
        ? MoveDownRight
        : Equal
  return (
    <li className="grid min-w-0 items-center gap-x-5 gap-y-2.5 bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k lg:grid-cols-[minmax(0,1fr)_minmax(16rem,1fr)_minmax(0,0.8fr)]">
      <div className="grid min-w-0 gap-1.5 wrap-anywhere">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h3 className="font-semibold">
            <span className="mr-1.5 text-(--accent)">{stage}</span>
            {boss}
          </h3>
          <span className="text-xs font-medium text-secondary-wh40k">
            {fight}
            {row.meta_team ? ' · ' + row.meta_team : ''}
          </span>
        </div>
        <AtlasLineup
          rec={row}
          heroMappings={heroMappings}
          label={stage + ' ' + boss + ' · ' + fight + ' lineup'}
        />
      </div>
      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <strong
            className={
              'inline-flex items-center gap-1 text-lg leading-tight tabular-nums ' +
              (row.is_gap
                ? 'text-(--danger)'
                : row.vs_average_pct > 0
                  ? 'text-(--success)'
                  : '')
            }
          >
            <Direction className="size-4" aria-hidden />
            {margin(row)}
          </strong>
          <span className="text-xs text-secondary-wh40k">
            {delta === 0
              ? row.vs_average_pct === 0
                ? 'Same average'
                : 'Less than 1 damage apart'
              : whole.format(Math.abs(delta)) +
                (delta < 0 ? ' below' : ' above') +
                ' average'}
          </span>
        </div>
        <Average
          isPlayer
          attacks={row.attack_count}
          damage={row.player_avg_damage}
          ceiling={ceiling}
        />
        <Average
          attacks={row.meta_attack_count}
          damage={row.meta_avg_damage}
          ceiling={ceiling}
        />
      </div>
      <div className="grid min-w-0 gap-1 wrap-anywhere">
        <p className="text-xs font-medium text-secondary-wh40k">
          {row.tier
            ? tiers[row.tier] + ' · Estimated percentile ' + row.percentile
            : 'Percentile unavailable'}
        </p>
        <div className="flex flex-wrap gap-x-3 text-xs tabular-nums">
          <span>
            P75{' '}
            <strong>
              {row.meta_p75_damage == null
                ? '—'
                : whole.format(row.meta_p75_damage)}
            </strong>
          </span>
          <span>
            P90{' '}
            <strong>
              {row.meta_p90_damage == null
                ? '—'
                : whole.format(row.meta_p90_damage)}
            </strong>
          </span>
        </div>
        <Link
          prefetch={false}
          className="mt-1 inline-flex min-h-11 items-center justify-between gap-2 rounded-lg bg-(--hover-bg) px-3 py-1 font-semibold text-(--accent) hover:underline"
          href={'/meta-atlas?' + href}
        >
          <span>
            Compare teams
            <span className="sr-only">
              {' '}
              for {stage} {boss} · {fight} · {row.team_composition}
            </span>
          </span>
          <ArrowUpRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </div>
    </li>
  )
}
function ComparisonGuide({
  summary
}: {
  summary: PerformanceReport['summary']
}) {
  return (
    <details className="min-w-0 border-b border-(--card-border) px-(--kit-pad) text-sm">
      <summary className="cursor-pointer py-3 font-medium text-(--accent) hover:underline">
        How the comparison works
      </summary>
      <div className="grid gap-2 pb-(--kit-pad) leading-relaxed text-secondary-wh40k lg:grid-cols-2 lg:gap-5">
        <div className="space-y-2">
          <p>
            Each result matches the same heroes and machine against the same
            boss, stage and encounter in this season. A gap means the player
            average is at least {MIN_SHORTFALL}% below the global average. We
            compare before rounding.
          </p>
          <p>
            Player history includes battles and bombs with a lineup. Older
            seasons omit one-off records with unique hero details. Each
            comparison needs {MIN_LINEUP_ATTACKS} player attacks and{' '}
            {MIN_BENCHMARK_ATTACKS} qualifying global attacks.
          </p>
          <p>
            The global sample excludes hits below 10,000 damage and some
            finishing blows. This can change the difference between the two
            averages.
          </p>
        </div>
        <div className="space-y-2">
          <p>
            P75 and P90 are the damage values at the 75th and 90th percentiles
            of the global sample. The estimate treats the average as the
            midpoint and uses those two values. A dash means the value is
            unavailable.
          </p>
          {summary.teams_estimated > 0 ? (
            <>
              <p>
                Average estimated percentile{' '}
                <strong className="text-primary-wh40k">
                  {summary.overall_percentile}
                </strong>{' '}
                across {summary.teams_estimated} of{' '}
                {summary.teams_with_meta_data} comparisons. Each lineup counts
                once per fight.
              </p>
              <dl className="flex flex-wrap gap-x-4 gap-y-1">
                {(Object.keys(tiers) as PerformanceTier[])
                  .filter((k) => summary.tier_distribution[k] > 0)
                  .map((k) => (
                    <div key={k} className="flex gap-1.5">
                      <dt>{tiers[k]}</dt>
                      <dd className="font-semibold text-primary-wh40k">
                        {summary.tier_distribution[k]}
                      </dd>
                    </div>
                  ))}
              </dl>
            </>
          ) : (
            <p>There aren’t enough distinct values to estimate a percentile.</p>
          )}
        </div>
      </div>
    </details>
  )
}

function NoComparison({ summary }: { summary: PerformanceReport['summary'] }) {
  const [title, message] =
    summary.teams_analyzed === 0
      ? [
          'No lineup history',
          'Check the exact player name or try another season. Older seasons omit single attempts.'
        ]
      : summary.teams_no_meta_match === 0
        ? [
            'More attacks needed',
            'A lineup needs at least ' +
              MIN_LINEUP_ATTACKS +
              ' recorded attacks against the same stage and encounter.'
          ]
        : [
            'No matching benchmark',
            'The same lineup needs at least ' +
              MIN_BENCHMARK_ATTACKS +
              ' qualifying global attacks for that stage and encounter. Try another season.'
          ]
  return (
    <div role="status" className="space-y-1 p-(--kit-pad) text-sm">
      <p className="font-semibold text-primary-wh40k">{title}</p>
      <p className="text-secondary-wh40k">{message}</p>
    </div>
  )
}

export function PerformanceGapSummary({
  report,
  heroMappings
}: {
  report: PerformanceReport
  heroMappings: Mappings
}) {
  const [view, setView] = useState<ComparisonFilter>('all')
  const { season, player_name, summary, all_teams } = report
  const shown = all_teams
    .filter(
      (row) =>
        view === 'all' ||
        (view === 'gaps' ? row.is_gap : row.vs_average_pct >= 0)
    )
    .sort((a, b) =>
      view === 'strong'
        ? b.vs_average_pct - a.vs_average_pct
        : a.vs_average_pct - b.vs_average_pct
    )
  const {
    teams_analyzed,
    teams_with_meta_data,
    teams_skipped_low_attacks,
    teams_no_meta_match,
    gaps_found
  } = summary
  return (
    <Panel
      flush
      title={
        <span className="wrap-anywhere">
          {player_name} · Season {season}
        </span>
      }
      headingLevel={2}
      meta={
        <span role="status" className="block wrap-anywhere">
          <span>
            {teams_with_meta_data} of {teams_analyzed} compared
          </span>
          {teams_skipped_low_attacks > 0 && (
            <>
              <span aria-hidden="true" className="opacity-60">
                {'\u00A0· '}
              </span>
              <span>
                {teams_skipped_low_attacks} with fewer than {MIN_LINEUP_ATTACKS}{' '}
                attacks
              </span>
            </>
          )}
          {teams_no_meta_match > 0 && (
            <>
              <span aria-hidden="true" className="opacity-60">
                {'\u00A0· '}
              </span>
              <span>{teams_no_meta_match} without a benchmark</span>
            </>
          )}
        </span>
      }
      actions={
        teams_with_meta_data > 0 ? (
          <SegmentedToggle<ComparisonFilter>
            className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:min-w-11 [&>button]:sm:text-sm"
            label="Filter comparisons"
            value={view}
            onChange={setView}
            options={[
              { value: 'all', label: 'All' },
              { value: 'gaps', label: 'Gaps' },
              { value: 'strong', label: 'At or above' }
            ]}
          />
        ) : null
      }
    >
      <ComparisonGuide summary={summary} />
      {teams_with_meta_data > 0 ? (
        <>
          <div
            role="status"
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 bg-(--bg-secondary) px-(--kit-pad) py-2 text-sm"
          >
            <span className="font-semibold text-primary-wh40k">
              {gaps_found
                ? gaps_found +
                  ' ' +
                  (gaps_found === 1 ? 'gap' : 'gaps') +
                  ' of ' +
                  MIN_SHORTFALL +
                  '% or more'
                : 'No gaps of ' + MIN_SHORTFALL + '% or more'}
            </span>
            <span className="text-xs text-secondary-wh40k">
              {shown.length} shown
              {shown.length > 1
                ? view === 'strong'
                  ? ' · Highest first'
                  : ' · Lowest first'
                : ''}
            </span>
          </div>
          {shown.length ? (
            <ol
              aria-label="Lineup comparisons"
              className="grid gap-px bg-(--card-border)"
            >
              {shown.map((row) => (
                <PerformanceGapCard
                  key={playerLineupKey(row)}
                  row={row}
                  season={season}
                  heroMappings={heroMappings}
                />
              ))}
            </ol>
          ) : (
            <p className="p-(--kit-pad) text-sm text-secondary-wh40k">
              {view === 'strong'
                ? 'Every matched lineup averaged less than the global sample.'
                : 'All compared lineups are within 10% of the global average or higher.'}{' '}
              Choose All to review the results.
            </p>
          )}
        </>
      ) : (
        <NoComparison summary={summary} />
      )}
    </Panel>
  )
}
