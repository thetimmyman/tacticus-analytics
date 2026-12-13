'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { ArrowUpRight, LandPlot } from 'lucide-react'
import { Panel, Stat, Skeleton } from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { useWarStats, useWarZones } from '../_hooks'
import { zoneDisplayName, zoneVisualId } from '@/app/lib/war/war-naming'
import { zoneIconUrl } from '../maps/_data/guild-war-map'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import type { WarStats, ZoneCell } from '../_types'
import { WarReadNotice } from '../_components/WarReadNotice'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const format = (n?: number) => (n == null ? '—' : number.format(n))

function Rates({
  stats,
  defense = false
}: {
  stats: WarStats
  defense?: boolean
}) {
  const attempts = defense ? stats.theirAttacks : stats.ourAttacks
  const rate = defense ? stats.holdRate : stats.winRate
  const points = defense ? stats.theirPoints : stats.ourPoints
  const average = defense
    ? attempts && points != null
      ? Math.round(points / attempts)
      : undefined
    : stats.avgScore
  const label = defense ? 'Defense' : 'Offense'
  const wins = defense ? stats.theirWins : stats.ourWins
  const count = wins == null ? undefined : defense ? attempts - wins : wins
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className="text-sm font-bold tabular-nums">
          {!attempts
            ? 'No attempts'
            : format(rate) + (defense ? '% held' : '% captured')}
        </span>
      </div>
      {attempts > 0 && (
        <BarMeter
          ariaLabel={label + (defense ? ' hold rate' : ' win rate')}
          size="sm"
          value={rate}
          animate={false}
          tone={defense ? 'success' : 'accent'}
        />
      )}
      <div className="grid grid-cols-3 gap-2">
        <Stat
          label={defense ? 'Holds' : 'Captures'}
          value={count == null ? '—' : format(count) + ' / ' + format(attempts)}
        />
        <Stat label={defense ? 'Conceded' : 'Points'} value={format(points)} />
        <Stat label="Per attack" value={attempts ? format(average) : '—'} />
      </div>
    </div>
  )
}

function Zones({ zones }: { zones: ZoneCell[] }) {
  const counts = new Map<
    string,
    { type: string; attacks: number; defends: number }
  >()
  for (const zone of zones) {
    const previous = counts.get(zone.zoneType) ?? {
      type: zone.zoneType,
      attacks: 0,
      defends: 0
    }
    previous.attacks += zone.offense.attacks
    previous.defends += zone.defense.defends
    counts.set(zone.zoneType, previous)
  }
  const rows = [...counts.values()].sort(
    (a, b) =>
      b.attacks + b.defends - a.attacks - a.defends ||
      zoneDisplayName(a.type).localeCompare(zoneDisplayName(b.type), 'en-US')
  )
  const max = Math.max(
    1,
    ...rows.map((row) => Math.max(row.attacks, row.defends))
  )
  return (
    <Panel
      title="Zone activity"
      headingLevel={2}
      meta="Attempts by zone type on a shared scale."
      flush
    >
      {rows.length === 0 ? (
        <p className="p-(--kit-pad) text-sm text-secondary-wh40k">
          No zone activity has synced for this match.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1.65fr)_1fr_1fr] gap-2 px-(--kit-pad) py-2 text-xs font-semibold text-secondary-wh40k">
            <span>Zone</span>
            <span className="text-right">Our attacks</span>
            <span className="text-right">Their attacks</span>
          </div>
          <ul className="divide-y divide-(--card-border) border-t border-(--card-border)">
            {rows.map((row) => {
              const src = zoneIconUrl(zoneVisualId(row.type))
              return (
                <li
                  key={row.type}
                  className="grid grid-cols-[minmax(0,1.65fr)_1fr_1fr] items-center gap-2 px-(--kit-pad) py-1.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium wrap-anywhere">
                    {src ? (
                      <Image
                        src={src}
                        alt=""
                        width={44}
                        height={44}
                        className="size-9 shrink-0 object-contain sm:size-11"
                      />
                    ) : (
                      <LandPlot
                        className="size-8 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {zoneDisplayName(row.type)}
                  </span>
                  {[row.attacks, row.defends].map((n, index) => (
                    <span
                      key={index === 0 ? 'offense' : 'defense'}
                      className="flex min-w-0 flex-col items-end justify-end gap-1 text-right font-semibold tabular-nums sm:flex-row sm:items-center sm:gap-2"
                    >
                      <span className="sr-only">
                        {index === 0 ? 'Our attacks' : 'Their attacks'}
                      </span>
                      <span className="min-w-8 sm:order-last">{format(n)}</span>
                      <span
                        aria-hidden="true"
                        className="h-1 w-full overflow-hidden rounded-full bg-(--card-border) sm:h-1.5"
                      >
                        <span
                          className={
                            'block h-full rounded-full ' +
                            (index === 0 ? 'bg-(--accent)' : 'bg-(--warning)')
                          }
                          style={{ width: (100 * n) / max + '%' }}
                        />
                      </span>
                    </span>
                  ))}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Panel>
  )
}

export default function WarSummaryClient({ warId }: { warId: string }) {
  const battles = useWarStats(warId)
  const zones = useWarZones(warId)
  const stats = battles.data
  const season = useSearchParams().get('season')
  const href = (path: string) =>
    getHrefWithSeason('/wars/' + encodeURIComponent(warId) + '/' + path, season)
  const link =
    'inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 text-center text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'
  return (
    <div className="grid min-w-0 items-start gap-(--kit-gap) text-primary-wh40k xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 space-y-(--kit-gap)">
        {battles.isError && (
          <WarReadNotice
            area="battles"
            busy={battles.isFetching}
            retry={() => void battles.refetch()}
            stale={!!stats}
          />
        )}
        {battles.isLoading && (
          <div role="status">
            <span className="sr-only">Loading battles…</span>
            <Skeleton className="h-48 rounded-xl" />
          </div>
        )}
        {stats && (
          <Panel title="Recorded battles" headingLevel={2}>
            {!stats.ourAttacks && !stats.theirAttacks ? (
              <p className="text-sm text-secondary-wh40k">
                No battles recorded yet
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 divide-y divide-(--card-border) sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-1 xl:divide-x-0 xl:divide-y">
                  <div className="pb-3 sm:pr-3 sm:pb-0 xl:pr-0 xl:pb-3">
                    <Rates stats={stats} />
                  </div>
                  <Rates stats={stats} defense />
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t border-(--card-border) pt-2 text-sm">
                  <p>
                    Perfect hits · both sides{' '}
                    <strong className="ml-1 tabular-nums">
                      {format(stats.perfectHits)}
                    </strong>
                  </p>
                  <p>
                    Our failed attacks{' '}
                    <strong className="ml-1 tabular-nums">
                      {format(stats.failedHits)}
                    </strong>
                  </p>
                </div>
                <p className="text-xs text-secondary-wh40k">
                  These points come from synced attempts, including any recorded
                  zone bonuses. The official score can change before new battles
                  sync.
                </p>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 items-stretch gap-1.5 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
              <Link
                href={href('board')}
                className="col-span-2 inline-flex min-h-11 items-center justify-center gap-1 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-2.5 text-sm font-semibold text-on-cta-wh40k hover:underline hover:filter-none sm:col-span-1 xl:col-span-2 2xl:col-span-1"
              >
                View board
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
              <Link href={href('perfect')} className={link}>
                Our perfect hits
              </Link>
              <Link href={href('failed')} className={link}>
                Our failed attacks
              </Link>
            </div>
          </Panel>
        )}
      </div>
      <div className="min-w-0 space-y-(--kit-gap)">
        {zones.isError && (
          <WarReadNotice
            area="zones"
            busy={zones.isFetching}
            retry={() => void zones.refetch()}
            stale={!!zones.data}
          />
        )}
        {zones.isLoading && (
          <div role="status">
            <span className="sr-only">Loading zones…</span>
            <Skeleton className="h-40 rounded-xl" />
          </div>
        )}
        {zones.data && <Zones zones={zones.data} />}
      </div>
    </div>
  )
}
