'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { ArrowDownRight, ChartLine, LockKeyhole, RotateCw } from 'lucide-react'
import { formatDamage } from '@tacticus/app-core/formatters'
import { type HistoryResponse } from '@/app/lib/player-stats/damage-history'
import { SeasonPlot, type Series } from './SeasonPlot'
import { seasonTimeline } from './season-history'
import { precise, signed } from './report-values'
import { BossHistory, DamageDetails } from './DamageHistoryDetails'

interface DamageTrendsChartProps {
  playerName: string
  guildCode: string
  selectedSeason?: string
}

type Result =
  | { kind: 'pending' | 'expired' | 'restricted' | 'failed' | 'empty' }
  | { kind: 'success'; data: HistoryResponse }

const surface =
  'min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)'
const heading = 'text-base font-semibold'

export function DamageTrendsChart(props: DamageTrendsChartProps) {
  return (
    <HistoryRequest
      key={JSON.stringify([props.guildCode, props.playerName])}
      {...props}
    />
  )
}

function HistoryRequest({
  playerName,
  guildCode,
  selectedSeason
}: DamageTrendsChartProps) {
  const [result, setResult] = useState<Result>({ kind: 'pending' })
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!playerName || !guildCode) return
    const controller = new AbortController()
    async function load(): Promise<Result> {
      const params = new URLSearchParams({
        player_name: playerName,
        guild_code: guildCode,
        limit: '10'
      })
      const response = await fetch('/api/meta/player-history?' + params, {
        signal: controller.signal
      })
      if (response.status === 403) return { kind: 'restricted' }
      if (response.status === 401) return { kind: 'expired' }
      if (!response.ok) return { kind: 'failed' }
      const data: HistoryResponse = await response.json()
      if (!Array.isArray(data?.seasons)) return { kind: 'failed' }
      if (!data.seasons.length) return { kind: 'empty' }
      if (
        !Array.isArray(data.boss_breakdown) ||
        !Array.isArray(data.trends?.trendline_points)
      )
        return { kind: 'failed' }
      return { kind: 'success', data }
    }
    function settle(response: Result) {
      if (!controller.signal.aborted) setResult(response)
    }
    void load().then(settle, () => settle({ kind: 'failed' }))
    return () => controller.abort()
  }, [playerName, guildCode, attempt])
  if (!playerName || !guildCode)
    return (
      <p className={surface}>
        Choose a player and guild to see attack history.
      </p>
    )
  if (result.kind === 'pending')
    return (
      <p role="status" className={surface + ' text-sm text-secondary-wh40k'}>
        Loading damage trends...
      </p>
    )
  if (result.kind === 'success')
    return <DamageReport data={result.data} selectedSeason={selectedSeason} />
  const restricted = result.kind === 'restricted'
  const expired = result.kind === 'expired'
  const empty = result.kind === 'empty'
  const Icon = restricted || expired ? LockKeyhole : ChartLine
  return (
    <section className={surface + ' flex items-start gap-3'}>
      <Icon
        aria-hidden
        className="mt-0.5 size-5 shrink-0 text-secondary-wh40k"
      />
      <div>
        <h3 className={heading}>
          {empty
            ? 'No Historical Data'
            : restricted
              ? 'Damage history is restricted'
              : expired
                ? 'Sign in to see damage history'
                : 'No history available'}
        </h3>
        <p
          role={result.kind === 'failed' ? 'alert' : 'status'}
          className="mt-1 text-sm text-secondary-wh40k"
        >
          {empty
            ? 'No battles or bombs were recorded for this player in this guild.'
            : restricted
              ? 'Damage history requires Meta Atlas access for this guild. You can still view the other report sections.'
              : expired
                ? 'Your session has ended.'
                : 'We couldn’t load attack history. Your other report sections are still available.'}
        </p>
        {expired && (
          <Link
            className="mt-1 inline-flex min-h-11 items-center font-medium underline underline-offset-4"
            href="/auth/login"
          >
            Sign in
          </Link>
        )}
        {result.kind === 'failed' && (
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
            onClick={() => {
              setResult({ kind: 'pending' })
              retry((n) => n + 1)
            }}
          >
            <RotateCw aria-hidden className="size-4" />
            Retry damage history
          </button>
        )}
      </div>
    </section>
  )
}

function DamageReport({
  data,
  selectedSeason
}: {
  data: HistoryResponse
  selectedSeason?: string
}) {
  const latestDetails = useRef<HTMLDetailsElement>(null)
  function jumpToLatest() {
    const details = latestDetails.current
    if (!details) return
    details.open = true
    const summary = details.querySelector('summary')
    summary?.focus({ preventScroll: true })
    summary?.scrollIntoView?.({ block: 'start' })
  }
  const [byBoss, setByBoss] = useState(false)
  const { trends, boss_breakdown: breakdown } = data
  const seasons = [...data.seasons].sort(
    (a, b) => Number(b.season) - Number(a.season)
  )
  const [latest, prior] = seasons
  const start = seasons.at(-1)
  if (!latest || !start) return null
  const comparable = prior && prior.avg_damage_per_attack > 0
  const selectionInRange = seasons.some((s) => s.season === selectedSeason)
  const period = prior
    ? 'S' + start.season + '–S' + latest.season
    : 'S' + latest.season
  const history = [...seasons]
    .reverse()
    .map((row, i) => ({ ...row, fit: trends.trendline_points[i] }))
  const points = seasonTimeline(history).map(({ row, period, season }) => ({
    season,
    period,
    average: row?.avg_damage_per_attack ?? null,
    total: row?.total_damage ?? null,
    fit: row?.fit ?? null
  }))
  const fitted =
    trends.has_enough_data &&
    history.some(
      (row) => row.avg_damage_per_attack !== latest.avg_damage_per_attack
    )
  const lines: Series[] = [{ key: 'average', name: 'Avg per attack' }]
  if (fitted)
    lines.push({
      key: 'fit',
      name: 'Trend',
      fit: true,
      color: 'var(--text-secondary)'
    })
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <div className={surface}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className={heading}>
              Attack history{' '}
              <span className="ml-1 inline-block text-sm font-medium text-secondary-wh40k">
                {period}
              </span>
            </h3>
            <p className="text-xs text-secondary-wh40k">
              Battles and bombs · {seasons.length} recorded{' '}
              {prior ? 'seasons' : 'season'} in this guild
            </p>
          </div>
          <div
            role="group"
            aria-label="Damage view"
            className="flex w-full gap-0.5 rounded-xl border border-(--card-border) bg-(--surface-well) p-0.5 sm:w-auto"
          >
            {['Summary', 'By Boss'].map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={byBoss === (i === 1)}
                onClick={() => setByBoss(i === 1)}
                className="min-h-11 flex-1 whitespace-nowrap rounded-lg border border-transparent px-3 text-sm font-semibold text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        {selectedSeason && selectedSeason !== latest.season && (
          <p className="mt-2 text-sm text-secondary-wh40k">
            This report shows the latest recorded attacks.{' '}
            {selectionInRange
              ? 'See S' + selectedSeason + ' in Season Details.'
              : 'S' + selectedSeason + ' is outside this history.'}
          </p>
        )}
        <div className="mt-3 flex min-w-0 flex-col justify-between gap-2 border-t border-(--card-border) pt-2 md:flex-row md:items-center md:gap-4">
          <dl className="grid flex-1 grid-cols-[1.15fr_1fr_0.7fr] items-start gap-1 text-xs tabular-nums text-secondary-wh40k sm:gap-x-4 sm:text-sm">
            <div>
              <dt>S{latest.season} per attack</dt>
              <dd className="mt-0.5 text-lg font-bold text-primary-wh40k sm:text-2xl">
                {formatDamage(latest.avg_damage_per_attack)}
              </dd>
              {comparable && (
                <dd className="flex flex-wrap gap-x-1">
                  <strong
                    className={
                      trends.change_pct < 0
                        ? 'text-(--danger)'
                        : trends.change_pct > 0
                          ? 'text-(--success)'
                          : ''
                    }
                  >
                    {signed(trends.change_pct)}
                  </strong>
                  vs S{prior.season}
                </dd>
              )}
            </div>
            <div>
              <dt>Total damage</dt>
              <dd className="mt-0.5 text-lg font-semibold text-primary-wh40k sm:text-2xl">
                {formatDamage(latest.total_damage)}
              </dd>
              <dd>
                {latest.bosses_fought}{' '}
                {latest.bosses_fought === 1 ? 'target' : 'targets'}
              </dd>
            </div>
            <div>
              <dt>Attacks</dt>
              <dd className="mt-0.5 text-lg font-semibold text-primary-wh40k sm:text-2xl">
                {precise(latest.total_attacks)}
              </dd>
            </div>
          </dl>
          {latest.best_boss && (
            <button
              type="button"
              onClick={jumpToLatest}
              className="group flex min-h-11 scroll-mt-24 min-w-0 items-center gap-3 rounded-xl border border-(--card-border) bg-linear-to-r/srgb from-[color-mix(in_srgb,var(--accent)_15%,transparent)] to-transparent p-2 text-left hover:border-(--accent) md:w-[38%] md:max-w-80"
            >
              <span className="sr-only">
                Open S{latest.season} attack details.{' '}
              </span>
              <span aria-hidden className="shrink-0">
                <BossPortrait
                  bossName={latest.best_boss}
                  size="medium"
                  className="size-11! sm:size-14!"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-secondary-wh40k">
                  Top target · {formatDamage(latest.best_boss_damage)} damage
                </span>
                <span className="mt-0.5 block text-sm font-semibold wrap-anywhere sm:text-base">
                  {getBossDisplayName(latest.best_boss)}
                </span>
              </span>
              <ArrowDownRight
                className="size-4 shrink-0 text-secondary-wh40k group-hover:text-primary-wh40k"
                aria-hidden
              />
            </button>
          )}
        </div>
      </div>
      {byBoss ? (
        <BossHistory seasons={seasons} breakdown={breakdown} />
      ) : (
        prior && (
          <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-2">
            <section className={surface}>
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <h4 className="text-sm font-semibold sm:text-base">
                  Avg Damage per Attack
                </h4>
                {fitted && (
                  <span className="text-xs tabular-nums text-secondary-wh40k">
                    R² {trends.regression_r2.toFixed(2)}
                  </span>
                )}
              </div>
              {trends.cagr_periods > 0 && (
                <p className="mt-1 text-xs text-secondary-wh40k">
                  <strong className="text-primary-wh40k">
                    {signed(trends.cagr)}
                  </strong>{' '}
                  compound growth per season
                </p>
              )}
              <SeasonPlot points={points} lines={lines} unit="damage" />
              {fitted && (
                <p className="text-xs text-secondary-wh40k">
                  The dashed line shows the trend. R² near 1 means recorded
                  averages follow that line closely.
                </p>
              )}
            </section>
            <section className={surface}>
              <h4 className="text-sm font-semibold sm:text-base">
                Total Damage by Season
              </h4>
              <p className="mt-1 text-xs text-secondary-wh40k">
                All attacks, including bombs
              </p>
              <SeasonPlot
                points={points}
                lines={[]}
                unit="damage"
                bars={{ key: 'total', name: 'Total damage' }}
              />
            </section>
          </div>
        )
      )}
      <DamageDetails
        latestDetails={latestDetails}
        seasons={seasons}
        breakdown={breakdown}
        selected={selectedSeason}
      />
    </div>
  )
}
