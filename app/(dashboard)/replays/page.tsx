import type { Metadata } from 'next'
import { requireAuth } from '@/app/lib/auth'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import {
  loadCommunityReplayFacets,
  loadCommunityReplayPage,
  readReplayQuery
} from '@/app/lib/replays/community-replay-catalog'
import { ReplayCatalogClient } from './ReplayCatalogClient'

export const metadata: Metadata = {
  title: 'Replays | Tacticus Analytics',
  description:
    'Find community raid replays by boss, unit, stage or map. Compare two lineups and their recorded damage.'
}

// Query-string filters and per-viewer RLS: never statically cache.
export const dynamic = 'force-dynamic'
type PageSearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function ReplaysPage({
  searchParams
}: {
  searchParams: PageSearchParams
}) {
  const { user } = await requireAuth()
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value
    if (first) params.set(key, first)
  }
  const { filters, page, sort } = readReplayQuery(params)
  // Only the optional guide link depends on playbook access. The replay list
  // and filter choices always use the signed-in viewer's own read policies.
  const [result, facets, guide] = await Promise.all([
    loadCommunityReplayPage(filters, { page, sort }),
    loadCommunityReplayFacets(),
    checkFeatureAccess(user.id, 'boss_playbooks')
  ])
  return (
    <ReplayCatalogClient
      key={user.id}
      result={result}
      facets={facets}
      filters={filters}
      sort={sort}
      canOpenGuide={guide?.has_access === true}
    />
  )
}
