import { redirect } from 'next/navigation'
import { db } from '@/app/lib/db'
import { assertUnbannedAuthUser } from '@/app/lib/api/session-user'
import { AppError } from '@/app/lib/errors/AppError'
import { createPageMetadata } from '@/app/lib/metadata'
import {
  loginPathForConsent,
  parseAuthorizationId
} from '@/app/lib/oauth/consent'
import { ConsentShell } from './ConsentShell'
import OAuthConsentClient from './OAuthConsentClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  ...createPageMetadata({
    title: 'Authorize app',
    description:
      'Review and approve an app that wants to access your Tacticus Analytics account.',
    path: '/oauth/consent'
  }),
  robots: { index: false, follow: false }
}

interface ConsentPageProps {
  searchParams: Promise<{ authorization_id?: string | string[] }>
}

export default async function OAuthConsentPage({
  searchParams
}: ConsentPageProps) {
  const authorizationId = parseAuthorizationId(
    (await searchParams).authorization_id
  )

  if (!authorizationId) {
    return (
      <ConsentShell
        title="This authorization link is not valid"
        message="The request is missing its authorization ID. Start the connection again from the app you were using."
      />
    )
  }

  const supabase = await db()
  const {
    data: { user }
  } = await supabase.auth.getUser()
  if (!user) redirect(loginPathForConsent(authorizationId))

  try {
    await assertUnbannedAuthUser(user)
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 403) {
      redirect('/auth/suspended')
    }
    return (
      <ConsentShell
        title="We could not check your account"
        message="Account checks are unavailable right now, so no app can be authorized. Try again in a few minutes."
      />
    )
  }

  return <OAuthConsentClient authorizationId={authorizationId} />
}
