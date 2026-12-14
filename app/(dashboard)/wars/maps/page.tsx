import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { requireAuth } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import MapsClient from './MapsClient'

export const metadata = createPageMetadata({
  title: 'War Maps',
  description:
    'Explore the season’s zones and board pool, then plan the guild’s defense.',
  path: '/wars/maps'
})

export const dynamic = 'force-dynamic'

export default async function Page({
  searchParams
}: {
  searchParams: Promise<{ view?: string | string[] }>
}) {
  const { user, profile } = await requireAuth()
  const access = await checkFeatureAccess(user.id, 'war_tracking')
  if (!access.has_access) redirect('/home')

  const { view } = await searchParams
  return (
    <Suspense fallback={null}>
      <MapsClient
        openPlanner={view === 'zones'}
        guildCode={profile.guild_code ?? ''}
        userRole={profile.role ?? 'member'}
      />
    </Suspense>
  )
}
