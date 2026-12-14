'use client'

import { useState } from 'react'
import { ChartColumn, ChevronDown } from 'lucide-react'
import { Panel, Stat, Skeleton } from '@tacticus/ui-kit'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { RecentAttempt } from '../_types'
import { useWarRecentActivity } from '../_hooks'
import { WarReadNotice } from './WarReadNotice'
import { battleNumber } from './BattleDetails'
import ActivityTable from './ActivityTable'
import ActivityFilterBar, {
  DEFAULT_FILTERS,
  applyActivityFilters
} from './ActivityFilterBar'

function distribution(
  rows: RecentAttempt[],
  key: 'kills' | 'buffLevel' | 'zoneType'
) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const value = row[key]
    const label =
      key === 'zoneType'
        ? zoneDisplayName(row.zoneType)
        : value == null
          ? 'Unknown'
          : (key === 'buffLevel' ? 'Debuff ' : '') + value
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].sort(([a, n], [b, m]) =>
    key === 'zoneType'
      ? m - n || a.localeCompare(b, 'en-US')
      : a.localeCompare(b, 'en-US', { numeric: true })
  )
}

function Distribution({
  title,
  counts,
  total
}: {
  title: string
  counts: [string, number][]
  total: number
}) {
  return (
    <div className="min-w-0">
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <dl className="space-y-1 text-xs">
        {counts.map(([label, count]) => (
          <div key={label} className="flex min-w-0 items-center gap-2">
            <dt className="min-w-0 flex-1 text-secondary-wh40k wrap-anywhere">
              {label}
            </dt>
            <dd className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-sm font-semibold tabular-nums">
              <span
                aria-hidden="true"
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-(--card-border)"
              >
                <span
                  className="block h-full bg-(--accent)"
                  style={{ width: (100 * count) / total + '%' }}
                />
              </span>
              <span className="min-w-6 text-right">{count}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function FailedStats({ rows }: { rows: RecentAttempt[] }) {
  const kills = rows.flatMap((row) => (row.kills == null ? [] : [row.kills]))
  const buffs = new Set(
    rows.flatMap((row) => (row.buffLevel == null ? [] : [row.buffLevel]))
  )
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Failures" value={rows.length} />
        <Stat
          label="Most kills"
          value={kills.length ? Math.max(...kills) : '—'}
        />
        <Stat label="Debuff tiers" value={buffs.size || '—'} />
      </div>
      <details className="group rounded-lg border border-(--card-border) px-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-sm font-semibold hover:underline">
          <ChartColumn aria-hidden="true" className="size-4 shrink-0" />
          Kills, debuffs and zones
          <ChevronDown
            className="ml-auto size-4 shrink-0 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="grid gap-4 border-t border-(--card-border) pt-3 md:grid-cols-3">
          <Distribution
            title="Kills per attack"
            counts={distribution(rows, 'kills')}
            total={rows.length}
          />
          <Distribution
            title="Debuff level"
            counts={distribution(rows, 'buffLevel')}
            total={rows.length}
          />
          <Distribution
            title="Zone"
            counts={distribution(rows, 'zoneType')}
            total={rows.length}
          />
        </div>
        <p className="py-3 text-xs text-secondary-wh40k">
          Each bar shows a share of the filtered attacks. At an assumed 200
          points per failure, the estimated missed score is{' '}
          {battleNumber(200 * rows.length)} points. The game does not report
          that estimate.
        </p>
      </details>
    </>
  )
}

export default function AttackReport({
  warId,
  kind
}: {
  warId: string
  kind: 'perfect' | 'failed'
}) {
  const perfect = kind === 'perfect'
  const { data, isLoading, isFetching, error, refetch } = useWarRecentActivity(
    warId,
    kind
  )
  const [filters, change] = useState(DEFAULT_FILTERS)
  const all = data?.attempts ?? []
  const rows = applyActivityFilters(all, filters)
  const zones = new Map<string, RecentAttempt[]>()
  if (perfect)
    for (const row of rows) {
      const attempts = zones.get(row.zoneType) ?? []
      attempts.push(row)
      zones.set(row.zoneType, attempts)
    }
  const scores = rows.flatMap((row) => (row.score == null ? [] : [row.score]))
  const name = perfect ? 'Perfect hits' : 'Failed attacks'
  return (
    <Panel
      title={name}
      headingLevel={2}
      meta={
        perfect
          ? 'Your guild’s perfect captures, grouped by zone type.'
          : 'Your guild’s unsuccessful attacks, including attempts that earned points.'
      }
    >
      <div className="space-y-3 text-primary-wh40k">
        {error && (
          <WarReadNotice
            area={perfect ? 'perfect hits' : 'failed attacks'}
            busy={isFetching}
            stale={!!data}
            retry={() => void refetch()}
          />
        )}
        {isLoading && (
          <div role="status">
            <span className="sr-only">Loading {name.toLowerCase()}…</span>
            <Skeleton className="h-48 rounded-lg" />
          </div>
        )}
        {data &&
          (all.length === 0 ? (
            <p className="text-sm text-secondary-wh40k">
              No {name.toLowerCase()} recorded for your guild in this match.
            </p>
          ) : (
            <>
              <ActivityFilterBar
                filters={filters}
                onChange={change}
                attempts={all}
              />
              {rows.length === 0 ? (
                <p role="status" className="text-sm text-secondary-wh40k">
                  No matching battles. Try another name or zone.
                </p>
              ) : (
                <>
                  {rows.length !== all.length && (
                    <p role="status" className="text-xs text-secondary-wh40k">
                      {rows.length} of {all.length} battles · Filtered totals
                    </p>
                  )}
                  {perfect ? (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        <Stat label="Hits" value={rows.length} />
                        <Stat label="Zone types" value={zones.size} />
                        <Stat
                          label="Known points"
                          value={
                            scores.length
                              ? battleNumber(
                                  scores.reduce(
                                    (total, score) => total + score,
                                    0
                                  )
                                )
                              : '—'
                          }
                        />
                      </div>
                      {[...zones].map(([type, group]) => (
                        <section
                          key={type}
                          className="min-w-0 space-y-2 border-t border-(--card-border) pt-3"
                        >
                          <h3 className="text-sm font-semibold wrap-anywhere">
                            {zoneDisplayName(type)} · {group.length}{' '}
                            {group.length === 1 ? 'hit' : 'hits'}
                          </h3>
                          <ActivityTable
                            rows={group}
                            label={zoneDisplayName(type) + ' perfect hits'}
                          />
                        </section>
                      ))}
                    </>
                  ) : (
                    <>
                      <FailedStats rows={rows} />
                      <ActivityTable rows={rows} label="Failed attacks" />
                    </>
                  )}
                </>
              )}
            </>
          ))}
      </div>
    </Panel>
  )
}
