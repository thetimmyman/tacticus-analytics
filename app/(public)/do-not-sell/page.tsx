import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import type { Metadata } from 'next'
import { CONTACT_EMAIL } from '@tacticus/app-core/app-config'
import { DoNotSell } from '../_policies/DoNotSell'
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title:
    'Do Not Sell My Personal Information - Tacticus Analytics | CCPA Rights',
  description:
    'Exercise your California Consumer Privacy Act (CCPA) rights to opt out of the sale of your personal information.',
  keywords:
    'ccpa, do not sell, personal information, privacy rights, california consumer privacy act',
  alternates: {
    canonical: '/do-not-sell'
  }
}

export default async function DoNotSellPage() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <DoNotSell email={CONTACT_EMAIL} />
    </>
  )
}
