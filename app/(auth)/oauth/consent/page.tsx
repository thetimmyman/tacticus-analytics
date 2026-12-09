import { notFound, redirect } from 'next/navigation'
import { Bot, Eye, ShieldAlert } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { db } from '@/app/lib/db'
import { createPageMetadata } from '@/app/lib/metadata'
import { isMcpEnabled } from '@/app/lib/mcp/config'
import {
  consentPath,
  displayHost,
  loginPathFor,
  parseAuthorizationId,
  resolveConsentUser,
  safeRedirectTarget
} from '@/app/lib/oauth/consent'
import { approveConsent, denyConsent } from './actions'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Connect an AI app',
  description:
    'Allow or deny an AI app read access to your Tacticus Analytics data.',
  path: '/oauth/consent'
})

const READS = [
  {
    title: "Your guild's raid results",
    copy: 'Season totals, boss damage and member performance.'
  },
  {
    title: 'Guild war results',
    copy: 'Opponent, result and score for finished wars.'
  },
  {
    title: 'Meta team definitions',
    copy: 'The team definitions the site uses.'
  }
]

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full space-y-5 p-5 sm:p-8 rounded-lg bg-(--bg-secondary) border border-(--card-border)">
        {children}
      </div>
    </div>
  )
}

function Problem({ title, copy }: { title: string; copy: string }) {
  return (
    <Shell>
      <div className="text-center space-y-3">
        <ShieldAlert
          aria-hidden
          className="h-10 w-10 mx-auto text-(--text-secondary)"
        />
        <h1 className="text-xl font-bold text-primary-wh40k">{title}</h1>
        <p className="text-sm text-secondary-wh40k">{copy}</p>
      </div>
    </Shell>
  )
}

type PageProps = {
  searchParams: Promise<{ authorization_id?: string; error?: string }>
}

export default async function Page({ searchParams }: PageProps) {
  if (!isMcpEnabled()) notFound()
  const params = await searchParams
  const id = parseAuthorizationId(params.authorization_id)
  if (!id) {
    return (
      <Problem
        title="This request is not valid"
        copy="Start connecting again from the AI app."
      />
    )
  }

  const supabase = await db()
  const caller = await resolveConsentUser(supabase)
  if (caller.state === 'signed-out') redirect(loginPathFor(consentPath(id)))
  if (caller.state === 'banned') redirect('/auth/suspended')

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id)
  if (error || !data) {
    return (
      <Problem
        title="This request has expired"
        copy="Requests last a few minutes. Start connecting again from the AI app."
      />
    )
  }
  if ('redirect_url' in data) {
    const target = safeRedirectTarget(data.redirect_url)
    if (target) redirect(target)
    return (
      <Problem
        title="This request is not valid"
        copy="Start again from the AI app."
      />
    )
  }

  const appName = data.client.name || 'An AI app'
  const returnHost = displayHost(data.redirect_uri)

  return (
    <Shell>
      <header className="space-y-2">
        <p className="text-micro font-semibold uppercase tracking-wide text-(--primary)">
          Connect an AI app
        </p>
        <div className="flex items-start gap-3">
          <Bot
            aria-hidden
            className="h-8 w-8 shrink-0 text-(--text-secondary)"
          />
          <h1 className="text-xl sm:text-2xl font-bold text-primary-wh40k break-words">
            Allow {appName} to read your data?
          </h1>
        </div>
      </header>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs sm:text-sm">
        <dt className="text-secondary-wh40k">Sends you back to</dt>
        <dd className="text-primary-wh40k font-medium break-all">
          {returnHost}
        </dd>
        <dt className="text-secondary-wh40k">Signed in as</dt>
        <dd className="text-primary-wh40k break-all">
          {data.user.email || 'your account'}
        </dd>
      </dl>

      <section aria-labelledby="reads-heading" className="space-y-3">
        <h2
          id="reads-heading"
          className="flex items-center gap-2 text-sm font-semibold text-primary-wh40k"
        >
          <Eye aria-hidden className="h-4 w-4" />
          It can read
        </h2>
        <ul className="space-y-2">
          {READS.map((item) => (
            <li key={item.title} className="text-xs sm:text-sm">
              <span className="font-medium text-primary-wh40k">
                {item.title}
              </span>
              <span className="text-secondary-wh40k">. {item.copy}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs sm:text-sm text-secondary-wh40k">
          It cannot change anything or post for you. Disconnect it any time from
          Connected apps on your profile.
        </p>
      </section>

      {params.error === 'decision' ? (
        <p role="alert" className="text-xs sm:text-sm text-primary-wh40k">
          That did not go through. Try again, or start again from the AI app.
        </p>
      ) : null}

      <div className="flex flex-col sm:flex-row gap-3">
        <form action={denyConsent} className="sm:flex-1">
          <input type="hidden" name="authorization_id" value={id} />
          <Button type="submit" variant="outline" className="w-full min-h-11">
            Deny
          </Button>
        </form>
        <form action={approveConsent} className="sm:flex-1">
          <input type="hidden" name="authorization_id" value={id} />
          <Button type="submit" className="w-full min-h-11">
            Allow
          </Button>
        </form>
      </div>
    </Shell>
  )
}
