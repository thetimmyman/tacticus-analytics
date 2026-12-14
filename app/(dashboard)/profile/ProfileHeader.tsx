import { ProfileThemeValue } from './ProfileThemeValue'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, ChevronDown, Pencil, Shield } from 'lucide-react'
import { Chip, ClientDate, PageHeader, Panel } from '@tacticus/ui-kit'

export interface ProfileDetails {
  displayLabel: string
  avatarUrl: string
  guildLabel: string
  role: string
  local: boolean
  email?: string
  level?: number | null
  power?: number | null
  joined?: string | null
  playerId?: string | null
  timezone?: string | null
  theme?: string | null
  active?: boolean | null
  shareUrl?: string | null
  discord?: string | null
  discordLinked?: boolean
  canLink?: boolean
  preferences: (string | null | undefined)[]
}

const number = new Intl.NumberFormat('en-US')
const action =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold'
export function ProfileHeader({ details }: { details: ProfileDetails }) {
  const { displayLabel, avatarUrl, guildLabel, role, local } = details
  const preferences = ['Primary team', 'Secondary team', 'Tertiary team']
  const fields = [
    { label: 'Player ID', value: details.playerId ?? 'Not set' },
    {
      label: 'Member since',
      value: details.joined ? (
        <ClientDate date={details.joined} format="date" />
      ) : (
        'Unknown'
      )
    },
    { label: 'Email', value: details.email },
    { label: 'Time zone', value: details.timezone ?? 'Not set' },
    {
      label: 'Theme preference',
      value: <ProfileThemeValue fallback={details.theme} />
    },
    {
      label: 'Status',
      value:
        details.active == null ? null : details.active ? 'Active' : 'Inactive'
    },
    ...details.preferences.map((value, i) => ({ label: preferences[i], value }))
  ]
  return (
    <>
      <PageHeader
        title="My profile"
        className="items-center justify-between gap-x-2 [&>div:first-child]:basis-auto [&>div:last-child]:basis-auto"
        actions={
          <Link
            className={
              action +
              ' bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-on-cta-wh40k hover:filter-none'
            }
            href="/profile/edit"
          >
            <Pencil aria-hidden className="size-4" />
            Edit profile
          </Link>
        }
      />
      <Panel flush className="overflow-hidden">
        <div className="relative isolate flex min-w-0 items-center gap-3 overflow-hidden bg-linear-to-r from-(--accent)/15 via-transparent to-(--accent)/5 p-(--kit-pad) sm:gap-4">
          <svg
            viewBox="0 0 360 120"
            fill="none"
            stroke="currentColor"
            aria-hidden
            className="pointer-events-none absolute top-1/2 -right-20 -z-10 h-40 w-auto -translate-y-1/2 text-accent-wh40k opacity-[.12] sm:right-[13rem] sm:opacity-20"
          >
            {[0, 1, 2, 3].map((i) => (
              <path
                key={i}
                d="M0 6h109l47 54-47 54H0"
                transform={'translate(' + i * 18 + ' 0)'}
                opacity={0.35 + i * 0.18}
              />
            ))}
            <path
              d="M210 0 264 60 210 120M225 0 279 60 225 120"
              strokeWidth="6"
              opacity=".4"
            />
            <path d="M260 0 309 54H360M260 120 309 66H360M305 60H360" />
            <path
              d="M124 -7 184 60 124 127M203 -7 263 60 203 127"
              strokeWidth="2"
            />
            <circle cx="184" cy="60" r="4" fill="currentColor" />
            <circle cx="263" cy="60" r="4" fill="currentColor" />
          </svg>
          <div className="size-18 shrink-0 rounded-2xl border border-(--accent)/60 bg-(--card-bg) p-1 shadow-sm sm:size-20">
            <Image
              src={avatarUrl}
              alt=""
              width={88}
              height={88}
              className="size-full rounded-xl object-cover"
              unoptimized
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1 sm:pr-52">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-lg font-bold tracking-tight wrap-anywhere sm:text-xl">
                {displayLabel}
              </h2>
              <Chip tone="neutral" className="text-xs">
                {role}
              </Chip>
              {local && (
                <Chip tone="neutral" className="text-xs">
                  Local profile
                </Chip>
              )}
            </div>
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-secondary-wh40k">
              <Shield
                aria-hidden
                className="size-4 shrink-0 text-accent-wh40k"
              />
              <span className="wrap-anywhere">{guildLabel}</span>
            </p>
            {(details.level != null || details.power != null) && (
              <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-0.5 pt-1 sm:absolute sm:top-1/2 sm:right-5 sm:-translate-y-1/2 sm:justify-end sm:gap-x-6 sm:pt-0">
                {details.level != null && (
                  <div className="flex flex-wrap items-baseline gap-1 sm:block">
                    <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                      Level
                    </dt>
                    <dd className="font-mono text-sm font-bold tabular-nums sm:text-xl">
                      {number.format(details.level)}
                    </dd>
                  </div>
                )}
                {details.power != null && (
                  <div className="flex flex-wrap items-baseline gap-1 sm:block">
                    <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                      Power
                    </dt>
                    <dd className="font-mono text-sm font-bold tabular-nums wrap-anywhere sm:text-xl">
                      {number.format(details.power)}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        </div>
        <details className="group border-t border-(--card-border)">
          <summary className="flex min-h-11 list-none items-center justify-between gap-3 rounded-md px-(--kit-pad) text-sm font-semibold focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
            Profile details
            <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
          </summary>
          <div className="space-y-2 px-(--kit-pad) pb-(--kit-pad)">
            <dl className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {fields.map(({ label, value }) =>
                value ? (
                  <div className="min-w-0 space-y-0.5" key={label}>
                    <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                      {label}
                    </dt>
                    <dd className="text-sm font-medium wrap-anywhere">
                      {value}
                    </dd>
                  </div>
                ) : null
              )}
              {details.discord && (
                <div>
                  <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                    {local
                      ? 'Local Discord alias'
                      : details.discordLinked
                        ? 'Linked Discord'
                        : 'Discord name'}
                  </dt>
                  <dd className="text-sm font-medium wrap-anywhere">
                    {details.discord}
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold empty:hidden">
              {details.canLink && !details.discordLinked && !local && (
                <a
                  className="inline-flex min-h-11 items-center hover:underline"
                  href="#connected-accounts"
                >
                  Link Discord
                </a>
              )}
              {local && !details.discord && (
                <Link
                  className="inline-flex min-h-11 items-center hover:underline"
                  href="/profile/edit"
                >
                  Set a local alias
                </Link>
              )}
              {details.shareUrl && (
                <a
                  href={details.shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1 hover:underline"
                >
                  View Tacticus profile{' '}
                  <ArrowUpRight aria-hidden className="size-4" />
                </a>
              )}
            </div>
            {local && (
              <p className="text-xs text-secondary-wh40k">
                Display names and aliases are local to this workspace.
              </p>
            )}
          </div>
        </details>
      </Panel>
    </>
  )
}
