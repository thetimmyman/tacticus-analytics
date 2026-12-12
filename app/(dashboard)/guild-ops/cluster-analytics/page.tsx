import { requireRole } from '@/app/lib/auth'
import { getServerClusterContext } from '@/app/lib/auth/cached-auth'
import { db } from '@/app/lib/db'
import { redirect } from 'next/navigation'
import LeaderAnalytics from '@/app/(dashboard)/leaderboards/components/LeaderAnalytics'
import { PageHeader } from '@tacticus/ui-kit'
import Link from 'next/link'

export const metadata = {
  title: 'Cluster Analytics | Guild Ops',
  description:
    'Cross-guild boss matrices and performance analytics for your cluster.'
}

/** Leaders in a cluster only; cluster-less leaders are sent home. */
export default async function ClusterAnalyticsPage({
  searchParams
}: {
  searchParams: Promise<{ season?: string }>
}) {
  const { profile } = await requireRole('leader')
  if (!profile.user_id) redirect('/dashboard')

  const clusterContext = await getServerClusterContext(profile.user_id)
  if (!clusterContext.clusterCode) redirect('/home')

  const { season } = await searchParams
  if (typeof season === 'string' && /^\d{1,6}$/.test(season))
    return <LeaderAnalytics season={season} />
  const supabase = await db()
  const { data, error } = await supabase.rpc('get_cluster_latest_season')
  if (error || !data)
    return (
      <>
        <PageHeader title="Cluster Analytics" />
        <p role="status" className="text-sm text-primary-wh40k">
          {error
            ? 'Couldn’t load the latest season.'
            : 'No cluster season available yet.'}
        </p>
        <Link
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-wh40k underline"
          href="/guild-ops/cluster-analytics"
          prefetch={false}
        >
          Check again
        </Link>
      </>
    )
  return <LeaderAnalytics season={String(data)} />
}
