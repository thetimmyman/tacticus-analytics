import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import type { Metadata } from 'next'

import { Terms } from '../_policies/Terms'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Terms and Conditions - Tacticus Analytics | Service Agreement',
  description:
    'Read the terms and conditions for using Tacticus Analytics. Understand your rights and responsibilities when using our guild raid analytics platform.',
  keywords:
    'tacticus analytics terms, service agreement, terms of service, user agreement, legal terms, conditions of use',
  alternates: {
    canonical: '/terms'
  }
}

export default async function TermsAndConditions() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <Terms />
    </>
  )
}
