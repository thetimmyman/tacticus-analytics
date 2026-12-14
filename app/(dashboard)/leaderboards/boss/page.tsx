import { PageHeader } from '@tacticus/ui-kit'
import dynamicImport from 'next/dynamic'
import { requireAuth } from '@/app/lib/auth'
import { getLatestSeason } from '@/app/lib/data/get-latest-season'
import { createPageMetadata } from '@/app/lib/metadata'
import { redirect } from 'next/navigation'

export const metadata = createPageMetadata({
  title: 'Boss Leaderboards',
  description:
    'View boss-specific guild raid leaderboards, top performers, and current season rankings.',
  path: '/leaderboards/boss'
})

const BossLeaderboards = dynamicImport(
  () => import('@/app/(dashboard)/leaderboards/components/BossLeaderboards'),
  {
    loading: () => (
      <div className="p-6 text-secondary-wh40k">
        Loading boss leaderboards...
      </div>
    )
  }
)

export default async function BossLeaderboardPage({
  searchParams
}: {
  searchParams: Promise<{ season?: string }>
}) {
  const user = await requireAuth()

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
  const userGuild = user.profile.guild_code
  if (!userGuild) redirect('/dashboard')

  return (
    <div className="min-w-0">
      <PageHeader title="Boss Leaderboards" />
      <BossLeaderboards
        key={currentSeason}
        initialSeason={currentSeason}
        userGuild={userGuild}
      />
    </div>
  )
}
