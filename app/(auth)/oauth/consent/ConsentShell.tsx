import type { ReactNode } from 'react'

interface ConsentShellProps {
  title: string
  message?: ReactNode
  children?: ReactNode
}

/** Same centred, compact card family as the sign-in page. */
export function ConsentShell({ title, message, children }: ConsentShellProps) {
  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6">
      <section
        aria-labelledby="consent-title"
        className="card-wh40k w-full max-w-md p-5 sm:p-6 space-y-4"
      >
        <h1 id="consent-title" className="text-xl font-bold text-primary-wh40k">
          {title}
        </h1>
        {message ? (
          <p className="text-sm text-secondary-wh40k">{message}</p>
        ) : null}
        {children}
      </section>
    </div>
  )
}
