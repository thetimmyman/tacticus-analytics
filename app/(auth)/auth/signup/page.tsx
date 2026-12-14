import { AccountFrame } from '@/app/components/auth/AccountFrame'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getAuthUser } from '@/app/lib/auth'
import SimplifiedSignupForm from './SimplifiedSignupForm'

export const metadata: Metadata = {
  title: 'Create Account | Tacticus Analytics',
  description:
    'Create your account to access the onboarding dashboard and guild analytics.'
}

export const dynamic = 'force-dynamic'

export default async function SignupPage() {
  const authData = await getAuthUser()

  if (authData?.user) {
    redirect('/onboarding')
  }

  return (
    <AccountFrame>
      <div className="text-center space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-primary-wh40k">
          Create your account
        </h1>
        <p className="text-sm text-secondary-wh40k">
          Join your guild or set one up after you sign in.
        </p>
      </div>
      <SimplifiedSignupForm />
    </AccountFrame>
  )
}
