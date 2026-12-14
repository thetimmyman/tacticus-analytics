import { Contributors } from './Contributors'
import { Metadata } from 'next'
import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import { getActiveMembershipProfile } from '@/app/lib/auth/active-membership-profile'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Acknowledgements | Tacticus Analytics',
  description: 'Honoring the contributors who made this project possible',
  alternates: {
    canonical: '/acknowledgements'
  }
}

const contributors = [
  { name: 'Towen' },
  { name: 'Djaff' },
  { name: 'Ouchkabibbles' },
  { name: 'ATH' },
  { name: 'Nandi' },
  { name: 'Aernz' },
  { name: 'Moo' },
  { name: 'FMG' },
  { name: 'Krogarth' },
  { name: 'Blastinator' },
  { name: 'TableTheTable' },
  { name: 'Eversor' },
  { name: 'Adj' },
  { name: 'KYi' },
  { name: 'Karlzone' },
  { name: 'xX3F4RXx' },
  { name: 'Tani' },
  { name: 'Slacker' },
  { name: 'HZM' }
]

export default async function AcknowledgementsPage() {
  const authData = await getAuthUser()
  const activeProfile = getActiveMembershipProfile(authData)

  let clusterName: string | undefined
  if (activeProfile) {
    try {
      const { getClusterInfoFromProfile } =
        await import('@/app/lib/utils/cluster')
      const clusterInfo = await getClusterInfoFromProfile({
        guild_code: activeProfile.guild_code ?? undefined
      })
      clusterName = clusterInfo.display_name
    } catch {
      // Use the default.
    }
  }

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <Contributors clusterName={clusterName} contributors={contributors} />
    </>
  )
}
