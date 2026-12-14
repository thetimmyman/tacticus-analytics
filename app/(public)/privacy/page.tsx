import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import type { Metadata } from 'next'
import { CONTACT_EMAIL } from '@tacticus/app-core/app-config'
import { PrivacyPolicy } from '../_policies/PrivacyPolicy'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Privacy Policy - Tacticus Analytics | Data Protection & Security',
  description:
    'Learn how Tacticus Analytics protects your data and privacy. This privacy policy covers data collection, usage, storage, and your rights regarding personal information.',
  keywords:
    'tacticus analytics privacy, data protection, privacy policy, data security, personal information, gdpr compliance',
  alternates: {
    canonical: '/privacy'
  }
}

export default async function PrivacyPolicyPage() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <PrivacyPolicy email={CONTACT_EMAIL} />
    </>
  )
}
