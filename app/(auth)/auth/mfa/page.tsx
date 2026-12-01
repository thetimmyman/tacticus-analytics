import { Suspense } from 'react'
import MfaChallenge from '@/app/components/auth/MfaChallenge'
import { LoadingSpinner } from '@tacticus/ui-kit/loading'
import { createPageMetadata } from '@/app/lib/metadata'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Two-Factor Verification',
  description:
    'Enter the code from your authenticator app to finish signing in to Tacticus Analytics.',
  path: '/auth/mfa'
})

type MfaPageProps = {
  searchParams: Promise<{ redirectTo?: string | string[] }>
}

export default async function MfaPage({ searchParams }: MfaPageProps) {
  const { redirectTo } = await searchParams
  const target = Array.isArray(redirectTo) ? redirectTo[0] : redirectTo

  return (
    <Suspense
      fallback={
        <div className="flex justify-center p-8">
          <LoadingSpinner message="Checking your sign-in…" size="md" />
        </div>
      }
    >
      <MfaChallenge redirectTo={target} />
    </Suspense>
  )
}
