import { AccountFrame } from '@/app/components/auth/AccountFrame'
import Link from 'next/link'
import { MailCheck } from 'lucide-react'
import { createPageMetadata } from '@/app/lib/metadata'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Confirm Email',
  description:
    'Instructions for verifying a new Tacticus Analytics account before accessing the command deck.',
  path: '/auth/confirm-email'
})

export default function ConfirmEmailPage() {
  return (
    <AccountFrame>
      <div className="space-y-3 text-center">
        <MailCheck
          aria-hidden="true"
          className="mx-auto size-9 text-primary-wh40k"
        />
        <h1 className="text-2xl font-bold tracking-tight">Check Your Email</h1>
        <p className="text-secondary-wh40k">
          Follow the link in your confirmation email to activate your account.
        </p>
        <p className="rounded-lg bg-(--bg-secondary) p-3 text-sm text-secondary-wh40k">
          If you don&apos;t see it in your inbox, check your spam or junk
          folder.
        </p>
        <div className="border-t border-(--card-border) pt-2 text-sm text-secondary-wh40k">
          Already confirmed?{' '}
          <Link
            href="/auth/login"
            className="inline-flex min-h-11 items-center font-semibold text-primary-wh40k underline underline-offset-4"
          >
            Sign in here
          </Link>
        </div>
      </div>
    </AccountFrame>
  )
}
