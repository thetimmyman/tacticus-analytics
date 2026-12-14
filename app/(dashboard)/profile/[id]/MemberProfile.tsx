'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Clock3, Network, Shield, UserRound } from 'lucide-react'
import { Avatar, Button, Chip, PageHeader, Panel } from '@tacticus/ui-kit'

const syncDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

function OwnProfile() {
  return (
    <Link
      href="/profile"
      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
    >
      <ArrowLeft className="size-4" aria-hidden />
      My profile
    </Link>
  )
}

interface MemberProfileProps {
  name: string
  role: string
  guild: string
  cluster: string | null
  lastSync: string | null
}

const term =
  'mb-1 flex items-center gap-1.5 text-xs font-medium text-secondary-wh40k'

export function MemberProfile({
  name,
  role,
  guild,
  cluster,
  lastSync
}: MemberProfileProps) {
  const date = lastSync ? Date.parse(lastSync) : NaN
  return (
    <div className="mx-auto max-w-3xl space-y-1 text-primary-wh40k">
      <OwnProfile />
      <Panel flush>
        <div className="flex min-w-0 items-center gap-3 border-b border-(--card-border) bg-linear-to-r from-(--hover-bg) to-transparent p-(--kit-pad)">
          <span aria-hidden className="shrink-0">
            <Avatar displayName={name} size="lg" />
          </span>
          <PageHeader
            className="mb-0 flex-1"
            kicker="Member profile"
            title={name}
            meta={<Chip className="text-xs">{role}</Chip>}
          />
        </div>
        <dl
          className={
            'grid gap-4 p-(--kit-pad) text-sm font-semibold wrap-anywhere ' +
            (cluster
              ? 'sm:grid-cols-[1fr_1fr_auto]'
              : 'sm:grid-cols-[1fr_auto]')
          }
        >
          <div>
            <dt className={term}>
              <Shield aria-hidden className="size-4" />
              Guild
            </dt>
            <dd>{guild}</dd>
          </div>
          {cluster && (
            <div>
              <dt className={term}>
                <Network aria-hidden className="size-4" />
                Cluster
              </dt>
              <dd>{cluster}</dd>
            </div>
          )}
          <div>
            <dt className={term}>
              <Clock3 aria-hidden className="size-4" />
              Last sync
            </dt>
            <dd>
              {lastSync && Number.isFinite(date) ? (
                <time dateTime={lastSync} className="tabular-nums">
                  {syncDate.format(date)} UTC
                </time>
              ) : (
                'No sync time available'
              )}
            </dd>
          </div>
        </dl>
      </Panel>
    </div>
  )
}

export function MemberUnavailable({ retry = false }: { retry?: boolean }) {
  const [pending, transition] = useTransition()
  const router = useRouter()
  return (
    <div className="mx-auto max-w-xl space-y-1 text-primary-wh40k">
      <OwnProfile />
      <Panel>
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-(--hover-bg) text-(--accent)">
            <UserRound aria-hidden className="size-5" />
          </span>
          <div className="min-w-0">
            <PageHeader
              title={
                retry ? 'Couldn’t load this profile' : 'Profile unavailable'
              }
              description={
                retry
                  ? 'Try loading the member’s profile again.'
                  : 'This link may be outdated, or the profile may be outside your guild or cluster.'
              }
            />
            {retry && (
              <Button
                type="button"
                className="min-h-11 text-sm"
                loading={pending}
                loadingText="Loading…"
                onClick={() => transition(() => router.refresh())}
              >
                Try again
              </Button>
            )}
          </div>
        </div>
      </Panel>
    </div>
  )
}
