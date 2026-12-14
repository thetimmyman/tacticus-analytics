'use client'

import { useState } from 'react'
import { ChevronRight, KeyRound, Search } from 'lucide-react'
import { Button, Chip, CopyableId, Input } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { guildLabel, visibleGuildCode } from './admin-guilds'
import { inviteDate, type Invitation } from './admin-invites'
import type { Guild } from './user-manager-shared'

export function GuildPicker({
  guilds,
  choose,
  close,
  selected
}: {
  guilds: Guild[]
  choose: (item: Guild) => void
  close: () => void
  selected?: string
}) {
  const [search, setSearch] = useState('')
  const [unclaimed, setUnclaimed] = useState(false)
  const term = search.trim().toLowerCase()
  const matches = guilds.filter(
    (g) =>
      (!unclaimed || (g.accounts_count === 0 && g.member_count)) &&
      [guildLabel(g), visibleGuildCode(g)].some((text) =>
        text.toLowerCase().includes(term)
      )
  )
  const unknown = guilds.some(
    (g) => g.accounts_count == null || g.member_count == null
  )
  return (
    <ModalShell size="md" ariaLabel="Select a guild" onClose={close}>
      <h3 className="pr-9 text-xl font-bold text-primary-wh40k">
        Select a guild
      </h3>
      <FilterBar
        inlineSearch
        search={
          <div className="relative min-w-0 flex-[2_1_12rem]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <Input
              type="search"
              autoComplete="off"
              aria-label="Find a guild"
              placeholder="Guild name or tag"
              className="min-h-11 pl-9! text-base placeholder:opacity-100! sm:text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
        primaryFilters={
          <button
            type="button"
            className="min-h-11 flex-auto rounded-lg border border-(--card-border) bg-(--surface-well) px-2 text-sm font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-semibold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
            aria-pressed={unclaimed}
            onClick={() => setUnclaimed(!unclaimed)}
          >
            No accounts yet
          </button>
        }
        activeCount={Number(!!search) + Number(unclaimed)}
        onReset={() => {
          setSearch('')
          setUnclaimed(false)
        }}
      />
      {unknown && (
        <p className="text-sm text-secondary-wh40k">
          Some counts are unavailable. Choose a guild to check its roster.
        </p>
      )}
      <ul className="divide-y divide-(--card-border) rounded-lg border border-(--card-border)">
        {matches.map((item) => (
          <li key={item.guild_code}>
            <button
              type="button"
              aria-current={selected === item.guild_code ? true : undefined}
              onClick={() => choose(item)}
              className="flex min-h-14 w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-(--hover-bg)"
            >
              <span className="min-w-0 flex-1 text-sm wrap-anywhere">
                <strong className="text-primary-wh40k">
                  {guildLabel(item)}
                </strong>{' '}
                <span className="text-xs text-secondary-wh40k">
                  {visibleGuildCode(item)}
                </span>
                <span className="block text-xs text-secondary-wh40k">
                  {item.accounts_count == null || item.member_count == null
                    ? 'Counts unavailable'
                    : item.member_count === 0
                      ? 'Empty roster'
                      : item.accounts_count +
                        ' of ' +
                        item.member_count +
                        ' profiles claimed'}
                </span>
              </span>
              {selected === item.guild_code ? (
                <Chip tone="good">Selected</Chip>
              ) : item.accounts_count === 0 && !!item.member_count ? (
                <Chip tone="accent">First invite</Chip>
              ) : null}
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            </button>
          </li>
        ))}
        {!matches.length && (
          <li className="p-3 text-sm text-secondary-wh40k">
            <span role="status">No matching guilds.</span>
          </li>
        )}
      </ul>
    </ModalShell>
  )
}

export function InviteReview({
  review,
  guild,
  now,
  busy,
  close,
  confirm
}: {
  review: Invitation
  guild: Guild
  now: number
  busy: boolean
  close: () => void
  confirm: () => void
}) {
  const group = [guildLabel(guild), visibleGuildCode(guild)]
    .filter(Boolean)
    .join(' · ')
  if (review.kind === 'view') {
    const { invite } = review
    return (
      <ModalShell size="sm" ariaLabel="Invite code" onClose={close}>
        <h3 className="flex items-center gap-2 pr-9 text-xl font-bold">
          <KeyRound aria-hidden="true" className="size-5" />
          Invite code
        </h3>
        <div className="text-sm wrap-anywhere">
          <strong className="block text-base">{invite.name}</strong>
          <span className="text-secondary-wh40k">
            {group}
            {invite.detail && ' · ' + invite.detail}
          </span>
        </div>
        {Date.parse(invite.expires_at) > now ? (
          <>
            <div className="flex min-h-16 justify-center rounded-lg border border-dashed border-(--accent) bg-(--bg-secondary) px-2">
              <CopyableId
                value={invite.code}
                label="invite code"
                maxChars={invite.code.length}
                className="justify-center gap-2 [&_code]:text-lg [&_code]:font-bold [&_code]:tracking-wider [&_button]:min-h-11 [&_button]:min-w-11 sm:[&_code]:text-xl"
              />
            </div>
            <p className="text-sm text-secondary-wh40k">
              Share privately with this player. They can use the code once at{' '}
              <code className="wrap-anywhere text-primary-wh40k">
                /onboarding/claim
              </code>
              .
            </p>
            <p className="text-sm font-medium">
              Expires {inviteDate(invite.expires_at)}
            </p>
          </>
        ) : (
          <p role="status">This code has expired.</p>
        )}
        <Button className="min-h-11 w-full text-sm" onClick={close}>
          Done
        </Button>
      </ModalShell>
    )
  }
  const create = review.kind === 'create'
  return (
    <ConfirmDialog
      open
      title={create ? 'Create an invite code?' : 'Revoke invite code?'}
      onConfirm={confirm}
      onCancel={close}
      busy={busy}
      busyLabel={create ? 'Checking player…' : 'Revoking…'}
      tone={create ? 'default' : 'danger'}
      confirmLabel={create ? 'Create code' : 'Revoke code'}
      description={
        <>
          <strong className="block text-base text-primary-wh40k">
            {review.target.display_name}
          </strong>
          <span>
            {group}
            {review.kind === 'create' &&
              review.target.role &&
              ' · ' + review.target.role}
          </span>
          <p className="mt-2">
            {review.kind === 'create'
              ? 'This player can claim their profile once. The code expires in seven days.'
              : 'The code created ' +
                inviteDate(review.target.created_at) +
                ' will stop working. You cannot undo this.'}
          </p>
        </>
      }
    />
  )
}
