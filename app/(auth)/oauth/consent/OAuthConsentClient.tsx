'use client'

import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js'
import { dbClient } from '@/app/lib/db/client'
import { InlineAlert } from '@/app/components/ui'
import {
  describeScopes,
  displayHost,
  safeClientRedirect
} from '@/app/lib/oauth/consent'
import { ConsentShell } from './ConsentShell'

type ConsentState =
  | { kind: 'loading' }
  | { kind: 'ready'; details: OAuthAuthorizationDetails }
  | { kind: 'redirecting'; message: string }
  | { kind: 'error'; title: string; message: string }

type Decision = 'approve' | 'deny'

const READ_ONLY_ACCESS = [
  'Guild raid summaries and boss damage',
  'Member performance and trends',
  'Meta teams',
  'Guild war results'
]

/** Kept as a seam so tests can observe the browser leaving the page. */
export const navigation = {
  assign(url: string) {
    window.location.assign(url)
  }
}

function errorState(title: string, message: string): ConsentState {
  return { kind: 'error', title, message }
}

const LOAD_FAILED = errorState(
  'This authorization request cannot be used',
  'It may have expired or already been answered. Start the connection again from the app you were using.'
)

export default function OAuthConsentClient({
  authorizationId
}: {
  authorizationId: string
}) {
  const [state, setState] = useState<ConsentState>({ kind: 'loading' })
  const [pending, setPending] = useState<Decision | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { data, error } =
          await dbClient().auth.oauth.getAuthorizationDetails(authorizationId)
        if (cancelled) return
        if (error || !data) return setState(LOAD_FAILED)
        if ('authorization_id' in data) {
          return setState({ kind: 'ready', details: data })
        }
        // Consent was already given for these scopes; continue to the app.
        const target = safeClientRedirect(data.redirect_url)
        if (!target) return setState(LOAD_FAILED)
        setState({
          kind: 'redirecting',
          message: 'Already authorized. Returning to the app…'
        })
        navigation.assign(target)
      } catch {
        if (!cancelled) setState(LOAD_FAILED)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authorizationId])

  async function decide(decision: Decision) {
    if (pending) return
    setPending(decision)
    const oauth = dbClient().auth.oauth
    try {
      const { data, error } =
        decision === 'approve'
          ? await oauth.approveAuthorization(authorizationId, {
              skipBrowserRedirect: true
            })
          : await oauth.denyAuthorization(authorizationId, {
              skipBrowserRedirect: true
            })
      const target = error ? null : safeClientRedirect(data?.redirect_url)
      if (!target) {
        setPending(null)
        return setState(
          errorState(
            'Your choice could not be saved',
            'Nothing was authorized. Start the connection again from the app you were using.'
          )
        )
      }
      setState({
        kind: 'redirecting',
        message:
          decision === 'approve'
            ? 'Authorized. Returning to the app…'
            : 'Access denied. Returning to the app…'
      })
      navigation.assign(target)
    } catch {
      setPending(null)
      setState(
        errorState(
          'Your choice could not be saved',
          'Nothing was authorized. Check your connection and start again from the app you were using.'
        )
      )
    }
  }

  if (state.kind === 'loading') {
    return (
      <ConsentShell title="Authorize app">
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading the authorization request…
        </p>
      </ConsentShell>
    )
  }

  if (state.kind === 'redirecting') {
    return (
      <ConsentShell title="Authorize app">
        <p role="status" className="text-sm text-secondary-wh40k">
          {state.message}
        </p>
      </ConsentShell>
    )
  }

  if (state.kind === 'error') {
    return (
      <ConsentShell title="Authorize app">
        <InlineAlert tone="danger" title={state.title} role="alert">
          {state.message}
        </InlineAlert>
      </ConsentShell>
    )
  }

  const { details } = state
  const clientName = details.client.name?.trim() || 'An unnamed app'
  const redirectHost = displayHost(details.redirect_uri)
  const scopes = describeScopes(details.scope)

  return (
    <ConsentShell
      title={`${clientName} wants to access your Tacticus Analytics account`}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-secondary-wh40k">Account</dt>
        <dd className="text-primary-wh40k break-all">{details.user.email}</dd>
        {redirectHost ? (
          <>
            <dt className="text-secondary-wh40k">Returns to</dt>
            <dd className="text-primary-wh40k break-all font-mono text-xs leading-5">
              {redirectHost}
            </dd>
          </>
        ) : null}
      </dl>

      <div>
        <h2 className="text-sm font-semibold text-primary-wh40k mb-2">
          It will be able to
        </h2>
        <ul className="space-y-1.5 text-sm text-primary-wh40k">
          {READ_ONLY_ACCESS.map((item) => (
            <li key={item} className="flex gap-2">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-(--success)"
              />
              <span>Read {item.toLowerCase()} for your guild</span>
            </li>
          ))}
          {scopes.map((scope) => (
            <li key={scope.scope} className="flex gap-2">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-(--success)"
              />
              <span>{scope.label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-secondary-wh40k">
          The connector&apos;s tools only read data, but approving lets this app
          act with your account&apos;s access. Only approve apps you trust. You
          can revoke access at any time from your profile.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          onClick={() => decide('deny')}
          disabled={pending !== null}
          aria-busy={pending === 'deny'}
          className="h-11 rounded-md border border-(--card-border) text-sm font-medium text-primary-wh40k hover:inset-ring-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent) disabled:opacity-50"
        >
          {pending === 'deny' ? 'Denying…' : 'Deny'}
        </button>
        <button
          type="button"
          onClick={() => decide('approve')}
          disabled={pending !== null}
          aria-busy={pending === 'approve'}
          className="h-11 rounded-md bg-(--accent) text-(--on-accent) text-sm font-semibold hover:bg-(--accent-fill-hover) focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {pending === 'approve' ? 'Allowing…' : 'Allow'}
        </button>
      </div>
    </ConsentShell>
  )
}
