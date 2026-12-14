import { Metadata } from 'next'
import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import { CreatorSupport } from './CreatorSupport'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Support the Creator | Tacticus Analytics',
  description:
    'Tacticus Analytics is 100% free. If you find it useful, you can leave a tip via Buy Me a Coffee or Patreon — purely optional.',
  alternates: {
    canonical: '/support-creator'
  },
  openGraph: {
    title: 'Support the Creator | Tacticus Analytics',
    description:
      'Tacticus Analytics is 100% free. If you find it useful, you can leave a tip via Buy Me a Coffee or Patreon — purely optional.',
    type: 'website'
  }
}

export default async function SupportCreatorPage() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <CreatorSupport />
    </>
  )
}
