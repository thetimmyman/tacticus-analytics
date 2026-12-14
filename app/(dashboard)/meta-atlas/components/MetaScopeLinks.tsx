'use client'

import Link from 'next/link'
import { useDataContext } from '@/app/lib/hooks/useDataContext'

interface MetaScopeLinksProps {
  hasCluster: boolean
  season?: string
}

// Labelled "Global Meta" because it is; `hasCluster` is an access gate, not a scope claim.
export function MetaScopeLinks({ hasCluster, season }: MetaScopeLinksProps) {
  if (!hasCluster) return null

  return (
    <Link
      href={
        season
          ? '/leaderboards/meta-analysis?season=' + encodeURIComponent(season)
          : '/leaderboards/meta-analysis'
      }
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-(--accent) underline-offset-4 hover:underline"
    >
      Global Meta
      <span aria-hidden="true">↗</span>
    </Link>
  )
}

export function ContextualMetaScopeLinks({ season }: { season?: string }) {
  const { context } = useDataContext()

  return (
    <MetaScopeLinks season={season} hasCluster={Boolean(context.clusterCode)} />
  )
}
