'use client'

import { useEffect, useId, useRef, useState } from 'react'
import {
  Button,
  ClientDate,
  DataTable,
  Panel,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { Copy, Check, Link2, Plus, RefreshCw, Unlink2 } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { inviteStatus } from '../invite-status'
import type {
  GuildDiscordLink as Link,
  ClusterInvite as Invite
} from '../types'
import { fieldStyle, primaryStyle } from './GuildDialog'

interface Props {
  clusterCode: string
  discordLinks: Link[]
  discordLinksLoading: boolean
  discordLinksError: string | null
  clusterInvites: Invite[]
  copiedInvite: string | null
  generatingInviteFor: string | null
  inviteSuccessMessage: string | null
  inviteError?: string | null
  copyFailure?: string | null
  deletingInviteId: number | null
  onRefresh: () => void
  onGenerateInvite: (guildCode: string) => Promise<boolean> | void
  onCopyInvite: (code: string) => void
  onDeleteInvite: (id: number) => Promise<boolean> | void
  onClearFeedback?: () => void
}

type Action = { guild: Link } | { invite: Invite; name: string }
const guildName = (link: Link) =>
  formatGuildDisplayLabel({
    display_name: link.displayName,
    guild_code: link.guildCode
  })
const button =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) disabled:cursor-default disabled:opacity-50'
const date = (value: string | null) =>
  value && Number.isFinite(Date.parse(value)) ? (
    <ClientDate date={value} format="full" />
  ) : (
    '—'
  )

function Connection({ link }: { link: Link }) {
  if (!link.discordLink)
    return (
      <div className="inline-flex items-center gap-1.5 text-sm font-medium text-secondary-wh40k">
        <Unlink2 aria-hidden className="size-4" />
        Not linked
      </div>
    )
  const { linkedAt, discordGuildId, linkedByUserId, invitedWithCode } =
    link.discordLink
  return (
    <div className="min-w-0 space-y-0.5 text-xs text-secondary-wh40k">
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-wh40k">
        <Link2 aria-hidden className="size-4 text-(--success)" />
        Linked
      </span>
      {linkedAt && <p>{date(linkedAt)}</p>}
      <details className="min-w-0">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-primary-wh40k">
          Server details
        </summary>
        <dl className="space-y-1 wrap-anywhere">
          <div>
            <dt>Server ID</dt>
            <dd className="font-mono text-primary-wh40k">{discordGuildId}</dd>
          </div>
          {linkedByUserId && (
            <div>
              <dt>Linked by</dt>
              <dd className="text-primary-wh40k">{linkedByUserId}</dd>
            </div>
          )}
          {invitedWithCode && (
            <div>
              <dt>Original invite</dt>
              <dd className="font-mono text-primary-wh40k">
                {invitedWithCode}
              </dd>
            </div>
          )}
        </dl>
      </details>
    </div>
  )
}

type CodeProps = {
  codes: Invite[]
  name: string
  now: number
  unavailable: boolean
  copied: string | null
  failed?: string | null
  error?: string | null
  copy: (code: string) => void
  confirm: (action: Action) => void
}
function InviteList({
  codes,
  name,
  now,
  unavailable,
  copied,
  failed,
  error,
  copy,
  confirm
}: CodeProps) {
  if (codes.length === 0)
    return <p className="text-sm text-secondary-wh40k">No invites</p>
  return (
    <ul className="min-w-0 divide-y divide-(--card-border)">
      {codes.map((invite) => {
        const state = inviteStatus(invite, now)
        const active = state === 'Active'
        const code = invite.inviteCode
        const done = code === copied
        return (
          <li
            key={invite.id}
            className="min-w-0 space-y-1.5 py-2 first:pt-0 last:pb-0"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <code className="min-w-0 text-sm font-semibold wrap-anywhere text-primary-wh40k select-all">
                {code || 'Unavailable'}
              </code>
              <span className="rounded-md border border-(--card-border) px-1.5 py-0.5 text-xs font-medium text-primary-wh40k">
                {state}
              </span>
            </div>
            <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-xs leading-relaxed text-secondary-wh40k tabular-nums">
              <span>
                {invite.currentUses} of {invite.maxUses} uses
              </span>
              <span>
                {invite.expiresAt ? (
                  <>
                    {state === 'Expired' ? 'Expired' : 'Expires'}{' '}
                    {date(invite.expiresAt)}
                  </>
                ) : (
                  'No expiry'
                )}
              </span>
              {invite.createdAt && (
                <span>Created {date(invite.createdAt)}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {active && (
                <button
                  type="button"
                  aria-label={(done ? 'Copied invite ' : 'Copy invite ') + code}
                  className={button}
                  disabled={unavailable}
                  onClick={() => {
                    if (inviteStatus(invite, Date.now()) === 'Active')
                      copy(code)
                  }}
                >
                  {done ? (
                    <Check aria-hidden className="size-4" />
                  ) : (
                    <Copy aria-hidden className="size-4" />
                  )}
                  {done ? 'Copied' : 'Copy'}
                </button>
              )}
              {invite.isActive && (
                <button
                  type="button"
                  disabled={unavailable}
                  className={button}
                  aria-label={'Disable invite ' + code}
                  aria-haspopup="dialog"
                  onClick={() => confirm({ invite, name })}
                >
                  Disable
                </button>
              )}
            </div>
            {failed === code && error && (
              <p
                role="alert"
                className="border-l-2 border-(--danger) pl-2 text-sm text-primary-wh40k"
              >
                {error}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function InviteDecision({
  choice,
  cancel,
  submit,
  error,
  busy
}: {
  choice: Action
  cancel: () => void
  submit: () => void
  error?: string | null
  busy: boolean
}) {
  const id = useId()
  const create = 'guild' in choice
  return (
    <ModalShell
      size="sm"
      titleId={id}
      onClose={busy ? undefined : cancel}
      closeOnBackdropClick={false}
      contentClassName="bg-(--dropdown-bg-solid)! p-4!"
    >
      <h2 id={id} className="text-lg font-bold wrap-anywhere">
        {create
          ? 'New invite for ' + guildName(choice.guild)
          : 'Disable invite for ' + choice.name + '?'}
      </h2>
      {create ? (
        <p className="text-sm leading-relaxed text-secondary-wh40k">
          This code works once and expires in 30 days. An officer can use it to
          link this guild or every enabled guild in the cluster. Only share it
          with a trusted officer.
        </p>
      ) : (
        <>
          <code className="block rounded-md bg-(--hover-bg) p-3 text-sm font-semibold wrap-anywhere">
            {choice.invite.inviteCode}
          </code>
          <p className="text-sm leading-relaxed text-secondary-wh40k">
            This code will stop working. Existing server connections will stay
            in place.
          </p>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="border-l-2 border-(--danger) pl-2 text-sm text-primary-wh40k"
        >
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          disabled={busy}
          variant="outline"
          className="min-h-11 px-3! text-sm"
          onClick={cancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={busy}
          variant={create ? 'default' : 'danger'}
          className={create ? primaryStyle : 'min-h-11 px-3! text-sm'}
          onClick={submit}
        >
          {busy ? 'Working…' : create ? 'Create invite' : 'Disable invite'}
        </Button>
      </div>
    </ModalShell>
  )
}

export function DiscordBotSection({
  clusterCode,
  discordLinks,
  discordLinksLoading,
  discordLinksError,
  clusterInvites,
  copiedInvite,
  generatingInviteFor,
  inviteSuccessMessage,
  inviteError,
  copyFailure,
  deletingInviteId,
  onRefresh,
  onGenerateInvite,
  onCopyInvite,
  onDeleteInvite,
  onClearFeedback
}: Props) {
  const [action, setAction] = useState<Action | null>(null)
  const [search, setSearch] = useState('')
  const [state, setState] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const input = useRef<HTMLInputElement>(null)
  const busy = !!generatingInviteFor || deletingInviteId !== null
  const unavailable = busy || discordLinksLoading || !!discordLinksError
  const connected = discordLinks.filter((link) => link.discordLink).length
  const rows = discordLinks.filter(
    (link) =>
      (!state || (state === 'linked') === !!link.discordLink) &&
      guildName(link).toLowerCase().includes(search.toLowerCase().trim())
  )
  const reset = () => {
    setSearch('')
    setState('')
    input.current?.focus()
  }
  useEffect(() => {
    const expiries = [
      ...clusterInvites,
      ...discordLinks.flatMap((link) => link.invites)
    ]
      .map((item) => Date.parse(item.expiresAt ?? ''))
      .filter((n) => n > now)
    if (!expiries.length) return
    const remaining = Math.max(1, Math.min(...expiries) - Date.now() + 1)
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(remaining, 2147483647)
    )
    return () => clearTimeout(timer)
  }, [now, clusterInvites, discordLinks])
  const choose = (next: Action | null) => {
    onClearFeedback?.()
    setAction(next)
  }
  async function confirm() {
    if (!action || unavailable) return
    const success = await ('guild' in action
      ? onGenerateInvite(action.guild.guildCode)
      : onDeleteInvite(action.invite.id))
    if (success !== false) setAction(null)
  }
  const codes = (name: string, invites: Invite[]) => (
    <InviteList
      name={name}
      now={now}
      copied={copiedInvite}
      failed={copyFailure}
      error={inviteError}
      copy={onCopyInvite}
      confirm={choose}
      unavailable={unavailable}
      codes={invites}
    />
  )
  const newInvite = (link: Link) => (
    <button
      type="button"
      className={button}
      disabled={unavailable}
      aria-label={'New invite for ' + guildName(link)}
      aria-haspopup="dialog"
      onClick={() => choose({ guild: link })}
    >
      <Plus aria-hidden className="size-4" />
      New invite
    </button>
  )
  const columns: DataTableColumn<Link>[] = [
    {
      key: 'guild',
      header: 'Guild',
      rowHeader: true,
      sortValue: guildName,
      render: (link) => (
        <span className="block min-w-24 max-w-52 text-sm font-semibold wrap-anywhere text-primary-wh40k">
          {guildName(link)}
        </span>
      )
    },
    {
      key: 'linked',
      header: 'Discord server',
      sortValue: (link) => Number(!!link.discordLink),
      render: (link) => <Connection link={link} />
    },
    {
      key: 'codes',
      header: 'Invites',
      sortValue: (link) =>
        link.invites.filter((invite) => inviteStatus(invite, now) === 'Active')
          .length,
      render: (link) => codes(guildName(link), link.invites)
    },
    {
      key: 'actions',
      header: 'Manage',
      sortable: false,
      align: 'right',
      render: newInvite
    }
  ]
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <Panel
        title="Discord connections"
        headingLevel={2}
        meta={
          discordLinks.length
            ? connected + ' of ' + discordLinks.length + ' guilds linked'
            : undefined
        }
        actions={
          <Button
            type="button"
            className="min-h-11 gap-1.5 text-sm"
            variant="outline"
            disabled={busy || discordLinksLoading}
            onClick={() => {
              onClearFeedback?.()
              onRefresh()
            }}
          >
            <RefreshCw aria-hidden className="size-4" />
            {discordLinksLoading
              ? 'Refreshing…'
              : discordLinksError
                ? 'Retry connections'
                : 'Refresh'}
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-secondary-wh40k">
          Choose a guild to create a code. In Discord, use{' '}
          <code className="font-semibold text-primary-wh40k">/link</code> for
          that guild or{' '}
          <code className="font-semibold text-primary-wh40k">
            /link-cluster
          </code>{' '}
          for every enabled guild in the cluster. Enter the code in{' '}
          <code className="text-primary-wh40k">invite-code</code>.
        </p>
      </Panel>
      {discordLinksError && (
        <p
          role="alert"
          className="border-l-2 border-(--danger) pl-2 text-sm text-primary-wh40k"
        >
          {discordLinks.length
            ? 'Couldn’t refresh connections. Showing the previous results. Retry before using an invite.'
            : 'Couldn’t load Discord connections. Try again.'}
        </p>
      )}
      {inviteError && !action && !copyFailure && (
        <p
          role="alert"
          className="border-l-2 border-(--danger) pl-2 text-sm text-primary-wh40k"
        >
          {inviteError}
        </p>
      )}
      {(inviteSuccessMessage || copiedInvite) && (
        <p role="status" className="text-sm font-medium text-primary-wh40k">
          {copiedInvite ? 'Invite copied.' : inviteSuccessMessage}
        </p>
      )}
      {clusterInvites.length > 0 && (
        <Panel title="Existing cluster invites" headingLevel={3}>
          {codes(clusterCode, clusterInvites)}
        </Panel>
      )}
      {!discordLinks.length ? (
        discordLinksLoading ? (
          <p role="status" className="text-sm text-secondary-wh40k">
            Loading connections…
          </p>
        ) : (
          !discordLinksError && (
            <p className="text-sm text-secondary-wh40k">
              Add a guild before creating a Discord invite.
            </p>
          )
        )
      ) : (
        <>
          <FilterBar
            inlineSearch
            search={
              <input
                type="search"
                className={fieldStyle + ' mt-0! flex-[1_1_10rem]'}
                ref={input}
                aria-label="Search connections"
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
                placeholder="Search guilds"
              />
            }
            primaryFilters={
              <select
                className={
                  fieldStyle +
                  ' mt-0! w-auto! grow [--select-arrow-space:1.6rem] [background-size:16px_16px] [background-position:right_5px_center] sm:max-w-52'
                }
                aria-label="Server connection"
                value={state}
                onChange={(e) => setState(e.currentTarget.value)}
              >
                <option value="">All guilds</option>
                <option value="linked">Linked</option>
                <option value="unlinked">Not linked</option>
              </select>
            }
            activeCount={Number(!!search) + Number(!!state)}
            onReset={reset}
          />
          {rows.length ? (
            <div className="min-w-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)">
              <DataTable<Link>
                columns={columns}
                rows={rows}
                rowKey={(link) => link.guildCode}
                stickyHeader
                defaultSort={{ key: 'guild', direction: 'asc' }}
                density="compact"
                aria-label="Discord connections"
                tableClassName="[&_tbody]:bg-[color-mix(in_srgb,var(--bg-secondary)_20%,transparent)]"
                mobileCard={(link) => (
                  <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="min-w-0 text-sm font-bold wrap-anywhere text-primary-wh40k">
                        {guildName(link)}
                      </h3>
                      {newInvite(link)}
                    </div>
                    <Connection link={link} />
                    <div className="border-t border-(--card-border) pt-2">
                      {codes(guildName(link), link.invites)}
                    </div>
                  </div>
                )}
              />
            </div>
          ) : (
            <p role="status" className="py-3 text-sm text-secondary-wh40k">
              No connections match your filters.
            </p>
          )}
        </>
      )}
      {action && (
        <InviteDecision
          choice={action}
          error={inviteError}
          busy={busy}
          cancel={() => choose(null)}
          submit={() => void confirm()}
        />
      )}
    </div>
  )
}
