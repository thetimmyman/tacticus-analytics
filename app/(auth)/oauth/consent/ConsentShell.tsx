import { InlineAlert } from '@/app/components/ui/InlineAlert'
import type { ReactNode } from 'react'
import { ArrowRight, ArrowLeft, AppWindow } from 'lucide-react'
import { AccountFrame } from '@/app/components/auth/AccountFrame'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'

const action =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 py-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

type Exit = 'home' | 'status' | 'review'

export function ConsentShell({
  title,
  message,
  children,
  exit,
  wide = false
}: {
  title: ReactNode
  message?: ReactNode
  children?: ReactNode
  exit?: Exit
  wide?: boolean
}) {
  return (
    <AccountFrame wide={wide}>
      <section
        className="space-y-4 text-sm wrap-anywhere"
        aria-labelledby="consent-title"
      >
        <header className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-secondary-wh40k">
            <AppWindow aria-hidden="true" className="size-5 text-(--accent)" />
            App connection
          </div>
          <h1
            id="consent-title"
            className="text-xl leading-tight font-bold tracking-tight text-primary-wh40k sm:text-2xl"
          >
            {title}
          </h1>
        </header>
        {message && <p className="text-base text-secondary-wh40k">{message}</p>}
        {children}
        {exit && (
          <div className="flex flex-wrap gap-2">
            {exit === 'review' && (
              <Link
                href="/profile#connected-apps"
                prefetch={false}
                className={action}
              >
                Review connected apps{' '}
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            )}
            {exit === 'status' && (
              <Link href="/status" prefetch={false} className={action}>
                Service status
              </Link>
            )}
            <Link href="/" prefetch={false} className={action}>
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
              Go home
            </Link>
          </div>
        )}
      </section>
    </AccountFrame>
  )
}
export function ConsentProblem({
  stage
}: {
  stage: 'details' | 'decision' | 'invalid' | 'account'
}) {
  if (stage === 'invalid')
    return (
      <ConsentShell
        exit="home"
        title="This authorization link is not valid"
        message="Start the connection again from the app you were using to get a new link."
      />
    )
  if (stage === 'account')
    return (
      <ConsentShell
        exit="status"
        title="We could not check your account"
        message="Account checks are unavailable right now, so no app can be authorized. Try again in a few minutes."
      />
    )

  const verify = stage === 'decision'
  return (
    <ConsentShell title="Authorize app" exit={verify ? 'review' : 'home'}>
      <InlineAlert
        tone="danger"
        role="alert"
        className="text-sm!"
        title={
          verify
            ? 'We could not confirm your choice'
            : 'This authorization request cannot be used'
        }
      >
        {verify
          ? 'Review the apps connected to your account before you try again.'
          : 'The request may have expired or already been answered. Start the connection again from the app you were using.'}
      </InlineAlert>
    </ConsentShell>
  )
}

export function ConsentProgress({ message }: { message: string }) {
  return (
    <ConsentShell title="Authorize app">
      <p role="status" className="text-secondary-wh40k">
        {message}
      </p>
    </ConsentShell>
  )
}
