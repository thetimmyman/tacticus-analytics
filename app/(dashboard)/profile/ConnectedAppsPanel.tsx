'use client'

import { useCallback, useEffect, useState } from 'react'
import type { OAuthGrant } from '@supabase/supabase-js'
import { ClientDate } from '@tacticus/ui-kit'
import { dbClient } from '@/app/lib/db/client'
import { ConfirmDialog, InlineAlert } from '@/app/components/ui'
import { describeScopes, displayHost } from '@/app/lib/oauth/consent'

type PanelState =
  | { kind: 'loading' }
  | { kind: 'ready'; grants: OAuthGrant[] }
  | { kind: 'error' }

/** Lists AI and other OAuth apps the user has authorized and lets them revoke each one. */
export function ConnectedAppsPanel() {
  const [state, setState] = useState<PanelState>({ kind: 'loading' })
  const [confirming, setConfirming] = useState<OAuthGrant | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [notice, setNotice] = useState<{
    tone: 'success' | 'danger'
    text: string
  } | null>(null)

  const load = useCallback(async () => {
    try {
      const { data, error } = await dbClient().auth.oauth.listGrants()
      setState(
        error || !data ? { kind: 'error' } : { kind: 'ready', grants: data }
      )
    } catch {
      setState({ kind: 'error' })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function revoke(grant: OAuthGrant) {
    setRevoking(true)
    try {
      const { error } = await dbClient().auth.oauth.revokeGrant({
        clientId: grant.client.id
      })
      if (error) throw error
      setNotice({
        tone: 'success',
        text: `${grant.client.name || 'The app'} can no longer access your account.`
      })
      setState((current) =>
        current.kind === 'ready'
          ? {
              kind: 'ready',
              grants: current.grants.filter(
                (g) => g.client.id !== grant.client.id
              )
            }
          : current
      )
    } catch {
      setNotice({
        tone: 'danger',
        text: 'Access could not be revoked. Try again.'
      })
    } finally {
      setRevoking(false)
      setConfirming(null)
    }
  }

  return (
    <div
      id="connected-apps"
      className="mt-8 card-wh40k p-4 sm:p-6 scroll-mt-24"
    >
      <h2 className="text-lg font-semibold text-primary-wh40k">
        Connected apps
      </h2>
      <p className="text-sm text-secondary-wh40k mb-4">
        Apps such as AI assistants you allowed to use your account. Revoking
        signs the app out.
      </p>

      {notice ? (
        <InlineAlert
          tone={notice.tone}
          role={notice.tone === 'danger' ? 'alert' : 'status'}
          className="mb-3"
        >
          {notice.text}
        </InlineAlert>
      ) : null}

      {state.kind === 'loading' ? (
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading connected apps…
        </p>
      ) : state.kind === 'error' ? (
        <InlineAlert
          tone="warning"
          title="Connected apps are unavailable"
          action={
            <button
              type="button"
              onClick={() => void load()}
              className="text-sm font-medium text-(--accent) underline"
            >
              Retry
            </button>
          }
        >
          We could not load the list. This does not mean no apps are connected.
        </InlineAlert>
      ) : state.grants.length === 0 ? (
        <p className="text-sm text-secondary-wh40k">No apps are connected.</p>
      ) : (
        <ul className="divide-y divide-(--card-border)">
          {state.grants.map((grant) => {
            const host = displayHost(grant.client.uri)
            const scopes = describeScopes(grant.scopes)
            return (
              <li
                key={grant.client.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-primary-wh40k break-words">
                    {grant.client.name || 'Unnamed app'}
                  </p>
                  <p className="text-xs text-secondary-wh40k">
                    {host ? <span className="font-mono">{host}</span> : null}
                    {host ? ' · ' : null}
                    {scopes.length
                      ? scopes.map((s) => s.label).join(', ')
                      : 'No profile scopes'}
                    {' · connected '}
                    <ClientDate date={grant.granted_at} format="date" />
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirming(grant)}
                  className="no-transition h-9 rounded-md border border-(--danger) px-3 text-sm font-medium text-primary-wh40k hover:bg-(--danger) hover:text-(--on-danger) focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent)"
                >
                  Revoke
                  <span className="sr-only">
                    {' '}
                    {grant.client.name || 'unnamed app'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirming !== null}
        tone="danger"
        title={`Revoke ${confirming?.client.name || 'this app'}?`}
        description="It will lose access to your data immediately and must be authorized again to reconnect."
        confirmLabel="Revoke access"
        busyLabel="Revoking…"
        busy={revoking}
        onCancel={() => setConfirming(null)}
        onConfirm={() => confirming && void revoke(confirming)}
      />
    </div>
  )
}
