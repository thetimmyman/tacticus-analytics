import { getCurrentUser } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import { SetupEntry } from '../SetupEntry'

export const metadata = createPageMetadata({
  title: 'Cluster Onboarding',
  description:
    'Set up a guild cluster for shared Tacticus Analytics leaderboards and coordination.',
  path: '/onboarding/cluster'
})

export default async function Page() {
  const account = await getCurrentUser()
  return <SetupEntry kind="cluster" signedIn={!!account} />
}
