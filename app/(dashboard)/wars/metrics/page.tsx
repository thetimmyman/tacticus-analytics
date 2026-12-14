import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireAuth } from '@/app/lib/auth'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import WarAnalytics from '@/app/(dashboard)/wars/_components/WarAnalytics'
import { PageHeader, Panel } from '@tacticus/ui-kit'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Guild Metrics | Tacticus Analytics',
  description:
    'Guild war participation, War Points scoring, and per-player performance metrics.'
}

export default async function GuildMetricsPage() {
  const { user, profile } = await requireAuth()

  const access = await checkFeatureAccess(user.id, 'war_tracking')
  if (!access.has_access) {
    redirect('/home')
  }

  if (!profile.guild_code) {
    return (
      <>
        <PageHeader title="Guild Metrics" />
        <Panel>
          <p className="text-sm text-secondary-wh40k">
            Join a guild to see war participation and performance metrics.
          </p>
        </Panel>
      </>
    )
  }

  return (
    <WarAnalytics key={profile.guild_code} guildCode={profile.guild_code} />
  )
}
