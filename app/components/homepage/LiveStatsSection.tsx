'use client'

import { useEffect, useRef, useState } from 'react'
import type { LiveStats } from '@/app/lib/data/get-live-stats'
import { formatNumber } from '@tacticus/app-core/formatters'
import { Crosshair, Shield, Swords, Users } from 'lucide-react'

const measures = [
  { key: 'activePlayers', label: 'Active players', icon: Users },
  { key: 'battlesTracked', label: 'Battles tracked', icon: Swords },
  { key: 'guilds', label: 'Guilds', icon: Shield },
  { key: 'totalDamage', label: 'Total damage', icon: Crosshair }
] as const

const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long',
  timeZone: 'UTC'
})

export function LiveStatsSection({
  initialStats
}: {
  initialStats: LiveStats | null
}) {
  const [refresh, setRefresh] = useState<LiveStats | null>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const stats = refresh ?? initialStats
  // An all-zero payload was the historical signal for missing public data.
  const empty = stats && measures.every(({ key }) => stats[key] === 0)

  useEffect(() => {
    const element = sectionRef.current
    if (
      !initialStats ||
      !element ||
      typeof IntersectionObserver === 'undefined'
    )
      return

    const controller = new AbortController()
    const update = async () => {
      if (controller.signal.aborted) return
      try {
        const response = await fetch('/api/public/live-stats', {
          cache: 'no-store',
          signal: controller.signal
        })
        if (!response.ok) return
        const next: LiveStats = await response.json()
        if (
          !controller.signal.aborted &&
          measures.every(({ key }) => Number.isFinite(next[key])) &&
          measures.some(({ key }) => next[key] > 0)
        ) {
          setRefresh(next)
        }
      } catch {
        // Preserve the server's figures and their provenance on a failed refresh.
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        if ('requestIdleCallback' in window) window.requestIdleCallback(update)
        else setTimeout(update, 200)
      },
      { rootMargin: '200px' }
    )
    observer.observe(element)
    return () => {
      controller.abort()
      observer.disconnect()
    }
  }, [initialStats])

  return (
    <section
      aria-label="Community totals"
      aria-busy={!stats}
      ref={sectionRef}
      className="border-y border-(--card-border) bg-(--dropdown-bg-solid)"
    >
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
          {measures.map(({ key, label, icon: Icon }) => (
            <div
              key={key}
              className="flex min-w-0 flex-col gap-1 sm:border-l sm:border-(--card-border) sm:pl-5 sm:first:border-0 sm:first:pl-0 lg:pl-10"
            >
              <dt className="flex items-center gap-1.5 font-mono text-micro font-semibold uppercase tracking-[0.09em] text-secondary-wh40k">
                <Icon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-(--primary)"
                />
                {label}
              </dt>
              <dd className="font-mono text-2xl font-bold tracking-tight text-primary-wh40k tabular-nums lg:text-3xl">
                {stats ? (
                  empty ? (
                    '—'
                  ) : (
                    formatNumber(stats[key])
                  )
                ) : (
                  <span className="inline-block h-6 w-24 animate-pulse rounded bg-(--hover-bg)" />
                )}
              </dd>
            </div>
          ))}
        </dl>
        {empty && (
          <p role="status" className="mt-2 text-sm text-secondary-wh40k">
            Community totals are unavailable.
          </p>
        )}
        {stats?.snapshotDate && (
          <p className="mt-2 text-sm text-secondary-wh40k">
            Snapshot from {dateFormat.format(new Date(stats.snapshotDate))}
          </p>
        )}
      </div>
    </section>
  )
}
