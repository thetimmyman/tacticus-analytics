import { redirect } from 'next/navigation'
import { requireAuth } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import MyWarClient from './MyWarClient'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'My War',
  description: 'Your own recent guild war attacks, newest first.',
  path: '/wars/my-war'
})

export default async function MyWarPage() {
  const { user } = await requireAuth()

  const access = await checkFeatureAccess(user.id, 'war_tracking')
  if (!access.has_access) {
    redirect('/home')
  }

  // The attack list is read through /api/wars/my-attacks, which derives the
  // guild and player from the session; nothing here is passed to it.
  return <MyWarClient />
}
