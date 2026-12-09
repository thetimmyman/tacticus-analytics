import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Bot } from 'lucide-react'
import { Button, ClientDate } from '@tacticus/ui-kit'
import { db } from '@/app/lib/db'
import { createPageMetadata } from '@/app/lib/metadata'
import { isMcpEnabled } from '@/app/lib/mcp/config'
import { loginPathFor, resolveConsentUser } from '@/app/lib/oauth/consent'
import { disconnectApp } from './actions'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Connected AI apps',
  description:
    'See and disconnect the AI apps that can read your Tacticus Analytics data.',
  path: '/oauth/connected-apps'
})

type PageProps = {
  searchParams: Promise<{ error?: string; disconnected?: string }>
}

export default async function Page({ searchParams }: PageProps) {
  if (!isMcpEnabled()) notFound()
  const params = await searchParams
  const supabase = await db()
  const caller = await resolveConsentUser(supabase)
  if (caller.state === 'signed-out')
    redirect(loginPathFor('/oauth/connected-apps'))
  if (caller.state === 'banned') redirect('/auth/suspended')

  const { data: grants, error } = await supabase.auth.oauth.listGrants()

  return (
    <div className="min-h-screen flex items-start sm:items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full space-y-5 p-5 sm:p-8 rounded-lg bg-(--bg-secondary) border border-(--card-border)">
        <header className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-primary-wh40k">
            Connected AI apps
          </h1>
          <p className="text-xs sm:text-sm text-secondary-wh40k">
            Apps you allowed to read your data. Disconnecting signs the app out
            at once.
          </p>
        </header>

        {params.disconnected ? (
          <p role="status" className="text-xs sm:text-sm text-primary-wh40k">
            App disconnected.
          </p>
        ) : null}
        {params.error === 'disconnect' ? (
          <p role="alert" className="text-xs sm:text-sm text-primary-wh40k">
            That app could not be disconnected. Try again.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-secondary-wh40k">
            Connected apps could not be loaded right now. Try again shortly.
          </p>
        ) : !grants || grants.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <Bot
              aria-hidden
              className="h-8 w-8 mx-auto text-(--text-secondary)"
            />
            <p className="text-sm font-medium text-primary-wh40k">
              No apps connected
            </p>
            <p className="text-xs sm:text-sm text-secondary-wh40k">
              When you connect an AI app, it appears here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-(--card-border)">
            {grants.map((grant) => (
              <li
                key={grant.client.id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 py-3"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-primary-wh40k break-words">
                    {grant.client.name || 'Unnamed app'}
                  </p>
                  <p className="text-xs sm:text-sm text-secondary-wh40k">
                    Read only. Allowed <ClientDate date={grant.granted_at} />
                  </p>
                </div>
                <form action={disconnectApp}>
                  <input
                    type="hidden"
                    name="client_id"
                    value={grant.client.id}
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    className="w-full sm:w-auto min-h-11"
                    aria-label={`Disconnect ${grant.client.name || 'this app'}`}
                  >
                    Disconnect
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <Link
          href="/profile"
          className="inline-block text-xs sm:text-sm text-(--primary) underline-offset-2 hover:underline"
        >
          Back to profile
        </Link>
      </div>
    </div>
  )
}
