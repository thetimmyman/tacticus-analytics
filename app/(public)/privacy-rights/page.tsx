import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import type { Metadata } from 'next'
import { CONTACT_EMAIL } from '@tacticus/app-core/app-config'
import { PrivacyRights } from '../_policies/PrivacyRights'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Your Privacy Rights - Tacticus Analytics | GDPR & Privacy Rights',
  description:
    'Learn about your privacy rights under GDPR, CCPA, and other data protection regulations.',
  keywords:
    'gdpr, privacy rights, data protection, ccpa, personal data, privacy laws',
  alternates: {
    canonical: '/privacy-rights'
  }
}

export default async function PrivacyRightsPage() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <PrivacyRights email={CONTACT_EMAIL} />
    </>
  )
}
