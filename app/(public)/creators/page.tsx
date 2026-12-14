import { Metadata } from 'next'
import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import { CreatorDirectory } from './CreatorDirectory'
import { CONTACT_EMAIL } from '@tacticus/app-core/app-config'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Content Creators | Tacticus Analytics',
  description:
    'Find Tacticus strategy guides, planning tools, roster resources, and community creators.',
  alternates: {
    canonical: '/creators'
  },
  openGraph: {
    title: 'Content Creators | Tacticus Analytics',
    description:
      'Find Tacticus strategy guides, planning tools, roster resources, and community creators.',
    type: 'website'
  }
}

export default async function CreatorsPage() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <CreatorDirectory email={CONTACT_EMAIL} />
    </>
  )
}
