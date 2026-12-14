import { PageHeader } from '@tacticus/ui-kit'
import dynamicImport from 'next/dynamic'
import { requireAuth } from '@/app/lib/auth'
import { getLatestSeason } from '@/app/lib/data/get-latest-season'
import { createPageMetadata } from '@/app/lib/metadata'
import { redirect } from 'next/navigation'

export const metadata = createPageMetadata({
  title: 'Overall Leaderboard',
  description:
    'View overall guild raid player rankings, season standings, and all-boss performance totals.',
  path: '/leaderboards/overall'
})

const OverallLeaderboard = dynamicImport(
  () => import('@/app/(dashboard)/leaderboards/components/OverallLeaderboard'),
  {
    loading: () => (
      <div className="p-6 text-secondary-wh40k">Loading leaderboard...</div>
    )
  }
)

export default async function OverallLeaderboardPage({
  searchParams
}: {
  searchParams: Promise<{ season?: string }>
}) {
  const { profile } = await requireAuth()

  // Service-role helper: get_latest_season is SECURITY INVOKER, and under caller RLS its
  // "EOT_GR_data" scan is ~10s per render. The latest season is a global scalar.
  const rpcSeason = await getLatestSeason()
  const { season } = await searchParams
  const currentSeason =
    typeof season === 'string' && /^\d{1,6}$/.test(season)
      ? season
      : rpcSeason
        ? String(rpcSeason)
        : '83'
  const userGuild = profile.guild_code
  if (!userGuild) redirect('/dashboard')

  return (
    <div className="min-w-0">
      <PageHeader title="Overall Leaderboard" />
      <OverallLeaderboard
        key={currentSeason}
        season={currentSeason}
        userGuild={userGuild}
      />
    </div>
  )
}
