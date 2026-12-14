'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  KeyRound,
  RefreshCw,
  TriangleAlert,
  X
} from 'lucide-react'
import { Button, Chip, Panel } from '@tacticus/ui-kit'
import { guildLabel, readGuilds, visibleGuildCode } from './admin-guilds'
import {
  inviteDate,
  memberState,
  type GuildMember,
  type Invitation
} from './admin-invites'
import { GuildPicker, InviteReview } from './AdminInviteDialogs'
import { useInviteFilters } from './InviteFilters'
import { RecentInviteCodes } from './RecentInviteCodes'
import { useAdminRead } from './useAdminRead'
import { useAdminInvites } from './useAdminInvites'
import type { Guild } from './user-manager-shared'

function Retry({
  name,
  message,
  refresh
}: {
  name: string
  message: string
  refresh: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p role="alert">{message}</p>
      <Button
        className="min-h-11 gap-2 text-sm"
        variant="outline"
        onClick={refresh}
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Retry {name}
      </Button>
    </div>
  )
}

const order = { Ready: 0, Invited: 1, Claimed: 2 }

function InviteRoster({
  members,
  open,
  now,
  fallback
}: {
  members: GuildMember[]
  fallback?: ReactNode
  open: (action: Invitation) => void
  now: number
}) {
  const state = (item: GuildMember) => memberState(item, now)
  const sorted = [...members].sort(
    (a, b) =>
      order[state(a)] - order[state(b)] ||
      a.display_name.localeCompare(b.display_name)
  )
  const { filters, rows } = useInviteFilters(
    sorted,
    state,
    8,
    'members',
    Object.keys(order)
  )
  if (fallback) return fallback
  if (!members.length)
    return (
      <p className="text-sm text-secondary-wh40k">
        This guild has no current members.
      </p>
    )
  return (
    <div className="space-y-(--kit-gap)">
      {filters}
      {!rows.length ? (
        <p role="status" className="text-sm">
          No players match these filters.
        </p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {rows.map((member) => {
            const status = state(member)
            const invite =
              status === 'Invited' ? member.active_invite_code : null
            const detail = member.role ? ' · ' + member.role : ''
            const name = member.display_name
            return (
              <li
                key={member.player_id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 py-2"
              >
                <div className="min-w-0 flex-[1_1_7rem] space-y-0.5 text-sm wrap-anywhere">
                  <strong className="block">{name}</strong>
                  {(member.role || invite) && (
                    <p className="text-xs text-secondary-wh40k capitalize">
                      {[member.role, invite ? 'Invited' : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {invite && (
                    <p className="text-xs text-secondary-wh40k">
                      Expires {inviteDate(invite.expires_at)}
                    </p>
                  )}
                </div>
                {invite ? (
                  <Button
                    variant="outline"
                    className="min-h-11 px-3! text-sm"
                    aria-label={'View current code for ' + name + detail}
                    onClick={() =>
                      open({
                        kind: 'view',
                        invite: { ...invite, name, detail: member.role }
                      })
                    }
                  >
                    View code
                  </Button>
                ) : status === 'Claimed' ? (
                  <Chip tone="good">Claimed</Chip>
                ) : (
                  <Button
                    variant="outline"
                    aria-label={'Invite ' + name + detail}
                    className="min-h-11 gap-2 px-3! text-sm [&>span>svg]:text-(--accent)"
                    onClick={() => open({ kind: 'create', target: member })}
                  >
                    <KeyRound aria-hidden="true" className="size-4" />
                    Invite
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function GuildInvites({ guild, change }: { guild: Guild; change: () => void }) {
  const {
    members,
    history,
    now,
    review,
    busy,
    notice,
    open,
    dismiss,
    refresh,
    close,
    confirm
  } = useAdminInvites(guild.guild_code)
  const feedback = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  function closeReview() {
    close()
    // Creation replaces the original Invite button with a new action.
    if (review?.kind === 'view' && review.created)
      requestAnimationFrame(() => {
        heading.current?.focus()
        heading.current?.scrollIntoView?.({ block: 'center' })
      })
  }
  useEffect(() => {
    if (!notice) return
    feedback.current?.focus()
    feedback.current?.scrollIntoView?.({ block: 'center' })
  }, [notice])
  const totals = Object.keys(order).map((status) => ({
    status,
    count:
      members.data?.filter((item) => memberState(item, now) === status)
        .length ?? 0
  }))
  return (
    <>
      {notice && (
        <div
          tabIndex={-1}
          ref={feedback}
          className="flex items-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm"
        >
          {notice.warning ? (
            <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
          ) : (
            <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
          )}
          <p className="flex-1" role={notice.warning ? 'alert' : 'status'}>
            {notice.message}
          </p>
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
            onClick={dismiss}
            aria-label="Dismiss invite message"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <Panel>
        <div className="mb-(--kit-gap) space-y-2 border-b border-(--card-border) pb-(--kit-pad)">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-wider wrap-anywhere text-secondary-wh40k uppercase">
                {visibleGuildCode(guild) || 'Player invites'}
              </p>
              <h3
                ref={heading}
                tabIndex={-1}
                className="text-base font-bold wrap-anywhere"
              >
                {guildLabel(guild)}
              </h3>
            </div>
            <Button
              variant="outline"
              aria-label="Change guild"
              className="min-h-11 min-w-11 shrink-0 gap-1 px-2! text-sm"
              onClick={change}
            >
              <span className="hidden min-[380px]:inline">Change guild</span>
              <span className="min-[380px]:hidden">Guild</span>{' '}
              <ChevronDown className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              aria-label="Refresh invites"
              className="size-11 min-h-11 shrink-0 px-0!"
              onClick={refresh}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
            </Button>
          </div>
          {!!members.data?.length && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div
                className="flex min-w-0 flex-1 basis-32 gap-0.5 overflow-hidden rounded-full sm:max-w-52"
                aria-hidden="true"
              >
                {totals.map(({ status, count }) =>
                  count > 0 ? (
                    <span
                      key={status}
                      style={{ flex: count }}
                      className={
                        'h-1.5 rounded-full ' +
                        (status === 'Ready'
                          ? 'bg-(--accent)'
                          : status === 'Invited'
                            ? 'bg-(--warning)'
                            : 'bg-(--success)')
                      }
                    />
                  ) : null
                )}
              </div>
              <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-secondary-wh40k">
                {totals.map(({ status, count }) => (
                  <li key={status} className="flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className={
                        'size-2 rounded-full ' +
                        (status === 'Ready'
                          ? 'bg-(--accent)'
                          : status === 'Invited'
                            ? 'bg-(--warning)'
                            : 'bg-(--success)')
                      }
                    />
                    <strong className="text-primary-wh40k">{count}</strong>
                    {status}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <InviteRoster
          members={members.data ?? []}
          open={open}
          now={now}
          fallback={
            members.failed ? (
              <Retry
                name="members"
                message="Could not load guild members."
                refresh={members.refresh}
              />
            ) : !members.data ? (
              <p role="status" className="text-sm">
                Loading members…
              </p>
            ) : null
          }
        />
      </Panel>
      <Panel
        title="Recent Invite Codes"
        meta="Up to 100 invites for this guild, newest first."
      >
        <RecentInviteCodes
          codes={history.data ?? []}
          open={open}
          now={now}
          fallback={
            history.failed ? (
              <Retry
                name="invites"
                message="Could not load recent invites."
                refresh={history.refresh}
              />
            ) : !history.data ? (
              <p role="status" className="text-sm">
                Loading invites…
              </p>
            ) : null
          }
        />
      </Panel>
      {review && (
        <InviteReview
          guild={guild}
          review={review}
          now={now}
          busy={busy}
          close={closeReview}
          confirm={confirm}
        />
      )}
    </>
  )
}

export function InviteCodeManager() {
  const guilds = useAdminRead('/api/admin/users/guilds', readGuilds)
  const [selected, setSelected] = useState('')
  const [picker, setPicker] = useState(false)
  const guild = guilds.data?.find((item) => item.guild_code === selected)
  const unclaimed =
    guilds.data
      ?.filter((item) => item.accounts_count === 0 && !!item.member_count)
      .sort((a, b) => (b.member_count ?? 0) - (a.member_count ?? 0)) ?? []
  return (
    <div className="space-y-(--kit-gap) text-primary-wh40k">
      {guild ? (
        <GuildInvites
          guild={guild}
          key={guild.guild_code}
          change={() => setPicker(true)}
        />
      ) : (
        <Panel>
          <div className="flex flex-wrap items-center gap-3">
            <span className="hidden size-12 shrink-0 place-items-center rounded-xl border border-(--card-border) bg-(--bg-secondary) text-(--accent) sm:grid">
              <KeyRound aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-[1_1_18rem]">
              <h3 className="font-semibold">Invite a player</h3>
              <p className="max-w-prose text-sm text-secondary-wh40k">
                Help a guild get its first account. Choose a player to create a
                single-use code that lasts seven days.
              </p>
            </div>
            {guilds.failed ? (
              <Retry
                name="guilds"
                message="Could not load guilds."
                refresh={guilds.refresh}
              />
            ) : !guilds.data ? (
              <p role="status" className="text-sm">
                Loading guilds…
              </p>
            ) : guilds.data.length ? (
              <Button
                className="min-h-11 w-full gap-2 text-sm sm:w-auto"
                onClick={() => setPicker(true)}
              >
                Select a guild{' '}
                <ChevronDown aria-hidden="true" className="size-4" />
              </Button>
            ) : (
              <p className="text-sm">No guilds have sync enabled.</p>
            )}
          </div>
          {unclaimed.length > 0 && (
            <div className="mt-(--kit-pad) border-t border-(--card-border) pt-(--kit-pad)">
              <h4 className="mb-2 text-sm font-semibold">
                Guilds with no accounts{' '}
                <span className="text-xs font-normal text-secondary-wh40k">
                  · {unclaimed.length > 3 ? '3 of ' : ''}
                  {unclaimed.length}
                </span>
              </h4>
              <ul className="grid gap-2 md:grid-cols-3">
                {unclaimed.slice(0, 3).map((item) => (
                  <li key={item.guild_code}>
                    <button
                      type="button"
                      onClick={() => setSelected(item.guild_code)}
                      className="flex min-h-14 w-full items-center gap-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 py-2 text-left text-sm hover:bg-(--hover-bg)"
                    >
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        <strong className="block">{guildLabel(item)}</strong>
                        <span className="block text-xs text-secondary-wh40k">
                          {[
                            visibleGuildCode(item),
                            item.member_count === 1
                              ? '1 player'
                              : item.member_count + ' players'
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}
      {picker && guilds.data && (
        <GuildPicker
          guilds={guilds.data}
          selected={selected}
          choose={(item) => {
            setSelected(item.guild_code)
            setPicker(false)
          }}
          close={() => setPicker(false)}
        />
      )}
    </div>
  )
}
