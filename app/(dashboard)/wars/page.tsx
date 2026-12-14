import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import dynamicImport from 'next/dynamic'
import { requireAuth } from '@/app/lib/auth'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
export const dynamic = 'force-dynamic'

const WarReportsOverview = dynamicImport(
  () => import('./_components/WarReportsOverview'),
  {
    loading: () => (
      <div role="status" className="p-(--kit-pad) text-sm text-secondary-wh40k">
        Loading war reports…
      </div>
    )
  }
)

export const metadata: Metadata = {
  title: 'War Reports | Tacticus Analytics',
  description: 'View your guild war history, results, and analytics.'
}

export default async function WarsIndexPage() {
  const { user, profile } = await requireAuth()

  const access = await checkFeatureAccess(user.id, 'war_tracking')
  if (!access.has_access) {
    redirect('/home')
  }

  if (!profile.guild_code) {
    return (
      <div className="space-y-2">
        <h1 className="text-xl font-bold sm:text-2xl text-primary-wh40k">
          War Reports
        </h1>
        <p className="mt-4 text-secondary-wh40k">
          Join a guild to see war reports. War data will appear here once your
          guild starts tracking.
        </p>
      </div>
    )
  }

  return <WarReportsOverview guildCode={profile.guild_code} />
}
