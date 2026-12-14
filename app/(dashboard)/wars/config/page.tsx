import { createPageMetadata } from '@/app/lib/metadata'
import { redirect } from 'next/navigation'
import { requireAuth } from '@/app/lib/auth'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import ConfigClient from './ConfigClient'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'War Config',
  description:
    'Plan guild strategy, build personal lineups and import war reports.',
  path: '/wars/config'
})

export default async function WarConfigPage() {
  const { user, profile } = await requireAuth()

  const access = await checkFeatureAccess(user.id, 'war_tracking')
  if (!access.has_access) {
    redirect('/home')
  }

  return (
    <ConfigClient
      guildCode={profile.guild_code ?? ''}
      userId={user.id}
      userRole={profile.role ?? 'member'}
    />
  )
}
