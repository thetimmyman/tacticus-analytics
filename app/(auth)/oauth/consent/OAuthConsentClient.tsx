'use client'
import { useEffect, useRef, useState } from 'react'
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js'
import { dbClient } from '@/app/lib/db/client'
import { safeClientRedirect } from '@/app/lib/oauth/consent'
import { ConsentProblem, ConsentProgress } from './ConsentShell'
import { ConnectionReview, type Decision } from './ConnectionReview'

type ConsentState =
  | { kind: 'loading' }
  | { kind: 'ready'; details: OAuthAuthorizationDetails }
  | { kind: 'redirecting'; message: string }
  | { kind: 'error'; stage: 'details' | 'decision' }

/** Kept as a seam so tests can observe the browser leaving the page. */
export const navigation = {
  assign(url: string) {
    window.location.assign(url)
  }
}

const LOAD_FAILED: ConsentState = { kind: 'error', stage: 'details' }
const UNCONFIRMED: ConsentState = { kind: 'error', stage: 'decision' }

interface RequestProps {
  authorizationId: string
}
export default function OAuthConsentClient({ authorizationId }: RequestProps) {
  // Never display another request's name or actions during a route change.
  return (
    <ConnectionRequest
      key={authorizationId}
      authorizationId={authorizationId}
    />
  )
}

function ConnectionRequest({ authorizationId }: RequestProps) {
  const active = useRef(false)
  const [state, setState] = useState<ConsentState>({ kind: 'loading' })
  const [pending, setPending] = useState<Decision | null>(null)

  useEffect(() => {
    active.current = true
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
      active.current = false
      cancelled = true
    }
  }, [authorizationId])

  async function decide(decision: Decision) {
    if (pending || !active.current) return
    setPending(decision)
    try {
      const oauth = dbClient().auth.oauth
      const { data, error } =
        decision === 'approve'
          ? await oauth.approveAuthorization(authorizationId, {
              skipBrowserRedirect: true
            })
          : await oauth.denyAuthorization(authorizationId, {
              skipBrowserRedirect: true
            })

      if (!active.current) return
      const target = error ? null : safeClientRedirect(data?.redirect_url)
      if (!target) return setState(UNCONFIRMED)
      setState({
        kind: 'redirecting',
        message:
          decision === 'approve'
            ? 'Authorized. Returning to the app…'
            : 'Access denied. Returning to the app…'
      })
      navigation.assign(target)
    } catch {
      if (active.current) setState(UNCONFIRMED)
    }
  }
  if (state.kind === 'loading')
    return <ConsentProgress message="Loading the authorization request…" />
  if (state.kind === 'redirecting')
    return <ConsentProgress message={state.message} />
  if (state.kind === 'error') return <ConsentProblem stage={state.stage} />
  return (
    <ConnectionReview
      details={state.details}
      pending={pending}
      onChoose={decide}
    />
  )
}
