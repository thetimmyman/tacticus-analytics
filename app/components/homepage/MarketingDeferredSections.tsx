'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ArrowRight } from 'lucide-react'

const GlobalLeaderboard = dynamic(
  () => import('./GlobalLeaderboard').then((mod) => mod.GlobalLeaderboard),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="space-y-2 rounded-lg border border-(--card-border) bg-card-bg p-4"
      >
        <span className="sr-only">Loading rankings…</span>
        {[1, 2, 3, 4, 5].map((row) => (
          <div
            key={row}
            className="h-12 animate-pulse rounded-lg bg-(--hover-bg)"
          />
        ))}
      </div>
    )
  }
)

export function MarketingDeferredSections() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-7 sm:px-6 sm:pb-10 lg:px-8">
      <GlobalLeaderboard />
      <Link
        href="/explore"
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-primary-wh40k hover:underline focus-visible:outline-2"
      >
        Explore all rankings{' '}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  )
}
