import type { OAuthAuthorizationDetails } from '@supabase/supabase-js'
import {
  BarChart3,
  ChartNoAxesCombined,
  Files,
  UserRound,
  Mail,
  UserRoundCheck,
  ContactRound,
  UsersRound,
  ShieldAlert
} from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { describeScopes, displayHost } from '@/app/lib/oauth/consent'
import { ConsentShell } from './ConsentShell'

export type Decision = 'approve' | 'deny'

const reports = [
  ['Read guild raid summaries and boss damage', BarChart3],
  ['Read member performance and trends', ChartNoAxesCombined],
  ['Read curated meta teams', UsersRound],
  ['Read guild war results for your guild', Files]
] as const

export function ConnectionReview({
  details,
  pending,
  onChoose
}: {
  details: OAuthAuthorizationDetails
  pending: Decision | null
  onChoose: (decision: Decision) => void
}) {
  const name = details.client.name?.trim() || 'An unnamed app'
  const destination = displayHost(details.redirect_uri)
  const scopes = describeScopes(details.scope)
  return (
    <ConsentShell
      wide
      title={
        <>
          <bdi>{name}</bdi> wants to access your Tacticus Analytics account
        </>
      }
    >
      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-xl border border-(--card-border) bg-(--bg-secondary) p-3">
        <dt className="text-secondary-wh40k">Account</dt>
        <dd className="font-medium">
          <bdi>{details.user.email}</bdi>
        </dd>
        <dt className="text-secondary-wh40k">Returns to</dt>
        <dd className="font-mono">
          <bdi dir="ltr">{destination || 'Destination unavailable'}</bdi>
        </dd>
      </dl>
      <div className="space-y-2">
        <h2 className="font-semibold" id="connected-reports">
          Connector reports
        </h2>
        <ul
          aria-labelledby="connected-reports"
          className="grid gap-x-4 gap-y-2 sm:grid-cols-2"
        >
          {reports.map(([description, Icon]) => (
            <li key={description} className="flex items-start gap-2">
              <Icon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-(--accent)"
              />
              <span>{description}</span>
            </li>
          ))}
        </ul>
        <p className="text-secondary-wh40k">
          Tacticus Analytics administrators can also read reports for other
          guilds.
        </p>
      </div>
      {scopes.length > 0 && (
        <div className="space-y-2">
          <h2 id="connected-scopes" className="font-semibold">
            Account information
          </h2>
          <ul aria-labelledby="connected-scopes" className="space-y-1.5">
            {scopes.map((scope) => {
              const Icon =
                scope.scope === 'email'
                  ? Mail
                  : scope.scope === 'openid'
                    ? UserRoundCheck
                    : scope.scope === 'profile'
                      ? ContactRound
                      : UserRound
              return (
                <li
                  key={scope.scope}
                  className="flex min-w-0 items-start gap-2"
                >
                  <Icon
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-(--accent)"
                  />
                  <bdi className="min-w-0">{scope.label}</bdi>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div className="rounded-xl border border-(--card-border) bg-(--warning-bg) p-3 text-primary-wh40k">
        <div className="mb-1 flex items-center gap-2 font-semibold">
          <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
          Only approve apps you trust.
        </div>
        <p>
          The connector tools only read data. Allowing access lets this app act
          with your account’s permissions. You can revoke access in your profile
          under Connected apps.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => onChoose('deny')}
          disabled={pending !== null}
          aria-busy={pending === 'deny'}
          className="min-h-11 px-2 text-sm font-semibold"
        >
          {pending === 'deny' ? 'Denying…' : 'Deny'}
        </Button>
        <Button
          type="button"
          onClick={() => onChoose('approve')}
          disabled={pending !== null}
          aria-busy={pending === 'approve'}
          className="min-h-11 px-2 text-sm font-semibold"
        >
          {pending === 'approve' ? 'Allowing…' : 'Allow'}
        </Button>
      </div>
      {pending && (
        <span className="sr-only" role="status">
          {pending === 'approve' ? 'Allowing' : 'Denying'} access…
        </span>
      )}
    </ConsentShell>
  )
}
