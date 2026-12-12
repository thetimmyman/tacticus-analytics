'use client'

import { useState } from 'react'
import { SeasonComparison, SeasonRecord } from './SeasonComparison'
import { SeasonPlot, SeriesMark, type Series } from './SeasonPlot'
import { seasonChartData, type SeasonResult } from './season-history'
import { signed } from './report-values'

export interface HistoricalPerformanceData {
  seasons: SeasonResult[]
}

const surface =
  'min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)'
const heading = 'text-base font-semibold'

function BenchmarkTrends({
  trends,
  cluster
}: {
  trends: ReturnType<typeof seasonChartData>
  cluster: boolean
}) {
  const [showFit, setShowFit] = useState(false)
  const hasGuild = trends.points.some((row) => row.vsGuild != null)
  const hasCluster =
    cluster && trends.points.some((row) => row.vsCluster != null)
  const choices = [
    {
      enabled: hasGuild,
      key: 'vsGuild',
      name: 'Guild',
      trend: trends.guild,
      color: 'var(--accent)',
      dash: undefined
    },
    {
      enabled: hasCluster,
      key: 'vsCluster',
      name: 'Cluster',
      trend: trends.cluster,
      color: 'var(--text-primary)',
      dash: '8 4'
    }
  ].filter((item) => item.enabled)
  const series: Series[] = choices.map(({ key, name, color, dash }) => ({
    key,
    name,
    color,
    dash
  }))
  if (showFit)
    for (const { key, name, color, trend } of choices)
      if (trend)
        series.push({
          key: key + 'Trend',
          name: name + ' trend',
          color,
          fit: true
        })
  const hasTrend = choices.some((item) => item.trend)
  return (
    <section aria-label="Against the average" className={surface}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className={heading}>Against the average</h3>
        {hasTrend && (
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-xs font-medium">
            <input
              type="checkbox"
              checked={showFit}
              onChange={(e) => setShowFit(e.currentTarget.checked)}
              className="size-4 accent-(--accent)"
            />
            Trend lines
          </label>
        )}
      </div>
      {choices.length > 0 ? (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {choices.map((item) => (
              <div key={item.key} className="flex items-center gap-1.5">
                <SeriesMark color={item.color} dash={item.dash} />
                <span className="text-secondary-wh40k">
                  {item.name + (item.trend ? ' trend' : '')}
                </span>
                {item.trend && (
                  <strong className="tabular-nums">
                    {signed(item.trend.slope, ' pt')}
                  </strong>
                )}
              </div>
            ))}
          </div>
          <SeasonPlot
            points={trends.points}
            unit="percent"
            lines={series}
            height={232}
          />
          <p className="mt-1 text-xs leading-relaxed text-secondary-wh40k">
            Zero marks the average.{' '}
            {hasTrend ? 'Trends show percentage points per season. ' : ''}Gaps
            mean no comparison was recorded.
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-secondary-wh40k">
          No matching average is available for these battles.
        </p>
      )}
    </section>
  )
}

export function HistoricalPerformanceSection({
  data,
  hasValidCluster,
  selectedSeason
}: {
  data: HistoricalPerformanceData
  hasValidCluster: boolean
  selectedSeason: string
}) {
  const { seasons } = data
  const trends = seasonChartData(seasons)
  const { points, damage, reliability } = trends
  const multiple = seasons.length > 1
  const hasDamage = points.some((row) => row.avgDamagePerToken != null)
  const hasScores = points.some((row) => row.reliability != null)
  const comparisonLines: Series[] = [
    { key: 'avgDamagePerToken', name: 'Per token' }
  ]
  if (damage)
    comparisonLines.push({
      key: 'damageTrend',
      name: 'Damage trend',
      color: 'var(--text-secondary)',
      fit: true
    })
  const reliabilityLines: Series[] = [
    { key: 'reliability', name: 'Reliability' }
  ]
  if (reliability)
    reliabilityLines.push({
      key: 'reliabilityTrend',
      name: 'Reliability trend',
      color: 'var(--text-secondary)',
      fit: true
    })
  return (
    <div className="space-y-(--kit-gap) text-primary-wh40k">
      <div
        className={
          'grid min-w-0 gap-(--kit-gap) ' + (multiple ? 'lg:grid-cols-2' : '')
        }
      >
        <SeasonComparison
          cluster={hasValidCluster}
          seasons={seasons}
          selected={selectedSeason}
        />
        {multiple && (
          <BenchmarkTrends trends={trends} cluster={hasValidCluster} />
        )}
      </div>
      {multiple && (
        <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-2">
          <section className={surface}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className={heading}>Damage per token</h3>
              {damage?.cagr != null && (
                <span className="text-sm font-semibold tabular-nums">
                  {signed(damage.cagr)}{' '}
                  <span className="text-xs font-normal text-secondary-wh40k">
                    per season
                  </span>
                </span>
              )}
            </div>
            {hasDamage ? (
              <>
                <p className="mt-1 text-xs text-secondary-wh40k">
                  Bars count tokens. The line shows damage per token
                  {damage ? ' with its trend dashed' : ''}.
                </p>
                <SeasonPlot
                  points={points}
                  unit="damage"
                  lines={comparisonLines}
                  bars={{ key: 'tokens', name: 'Tokens' }}
                />
                {damage?.cagr != null && (
                  <p className="text-xs text-secondary-wh40k">
                    Compound growth uses the first and last recorded averages.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-secondary-wh40k">
                Damage averages are unavailable.
              </p>
            )}
          </section>
          <section aria-label="Reliability" className={surface}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className={heading}>Reliability</h3>
              {reliability && (
                <span className="text-sm tabular-nums">
                  <span className="text-xs text-secondary-wh40k">Trend </span>
                  <strong>{signed(reliability.slope, ' pt')}</strong>{' '}
                  <span className="text-xs text-secondary-wh40k">
                    per season
                  </span>
                </span>
              )}
            </div>
            {hasScores ? (
              <>
                <p className="mt-1 text-xs text-secondary-wh40k">
                  Score out of 100{reliability ? ' with its trend dashed' : ''}.
                </p>
                <SeasonPlot
                  points={points}
                  unit="score"
                  lines={reliabilityLines}
                />
              </>
            ) : (
              <p className="mt-2 text-sm text-secondary-wh40k">
                No reliability scores are available for these seasons.
              </p>
            )}
          </section>
        </div>
      )}
      <SeasonRecord
        cluster={hasValidCluster}
        seasons={seasons}
        selected={selectedSeason}
      />
    </div>
  )
}
