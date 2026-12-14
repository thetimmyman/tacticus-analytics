import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import dynamicImport from 'next/dynamic'
import { requireRole } from '@/app/lib/auth'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'

const GuildWarExplorerClient = dynamicImport(
  () => import('./GuildWarExplorerClient'),
  {
    loading: () => (
      <div role="status" className="p-(--kit-pad) text-secondary-wh40k">
        Loading war reports…
      </div>
    )
  }
)

export const metadata: Metadata = {
  title: 'Guild War Explorer | Tacticus Analytics',
  description:
    'Find a match, review attacks from either side and check zone assignments for your guild.'
}

export default async function GuildWarExplorerPage() {
  const { user, profile } = await requireRole('member')

  const access = await checkFeatureAccess(user.id, 'war_explorer')

  if (!access.has_access) {
    redirect('/home')
  }

  return (
    <GuildWarExplorerClient
      guildCode={profile.guild_code}
      releaseStage={access.stage}
    />
  )
}
