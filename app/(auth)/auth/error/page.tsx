import { Suspense } from 'react'
import { createPageMetadata } from '@/app/lib/metadata'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { checkingSignIn } from '@/app/components/error/recovery'
import ClientPage from './ClientPage'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Authentication Error',
  description:
    'Review authentication errors and recover access to your Tacticus Analytics account.',
  path: '/auth/error'
})

export default function Page() {
  return (
    <Suspense fallback={<RecoveryPanel notice={checkingSignIn} />}>
      <ClientPage />
    </Suspense>
  )
}
