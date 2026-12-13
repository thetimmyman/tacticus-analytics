import { requireAuth } from '@/app/lib/auth'
import MetaAnalysisClient from './MetaAnalysisClient'
import { getLatestSeason } from '@/app/lib/utils/season'
import { getServerClusterContext } from '@/app/lib/auth/cached-auth'
import { readSelection } from './_utils/analysis'
import { resolveEffectiveSeason } from '@/app/lib/season-date/precedence'
import { EmptyState, PageHeader } from '@tacticus/ui-kit'
import { redirect } from 'next/navigation'
import { createPageMetadata } from '@/app/lib/metadata'

// "Global", not "Cluster": title, share card and SEO are scope claims for a global aggregate.
export const metadata = createPageMetadata({
  title: 'Global Meta Analysis',
  description:
    'Analyze consistent raid team compositions from global guild raid data.',
  path: '/leaderboards/meta-analysis'
})

export default async function MetaAnalysisPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { profile } = await requireAuth()

  if (!profile.user_id) {
    redirect('/dashboard')
  }

  const clusterContext = await getServerClusterContext(profile.user_id)

  if (!clusterContext.clusterCode) {
    redirect('/dashboard')
  }

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v))
    else if (value) params.set(key, value)
  }
  const season = resolveEffectiveSeason(
    params.get('season') ?? undefined,
    await getLatestSeason()
  )
  if (!season)
    return (
      <>
        <PageHeader title="Meta Analysis" />
        <EmptyState title="Season data unavailable">
          Choose a season in the navigation or reload the page to try again.
        </EmptyState>
      </>
    )
  return (
    <MetaAnalysisClient
      key={season}
      initialSeason={season}
      initialSelection={readSelection(params)}
    />
  )
}
