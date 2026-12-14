'use client'

import { useId, useRef, useState } from 'react'
import { Button, Chip, Input, Panel } from '@tacticus/ui-kit'
import {
  Eye,
  EyeOff,
  History,
  RefreshCw,
  Search,
  ShieldOff
} from 'lucide-react'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import {
  formatBanDate,
  identifiers,
  SUBJECT_LABELS,
  type BanGroup
} from './ban-ledger'
import { useBanLedger } from './useBanLedger'

export { formatLocalDateTimeInputValue } from './ban-ledger'
export { BanUserDialog } from './BanUserDialog'

function IdentifierList({ group }: { group: BanGroup }) {
  return (
    <dl className="grid min-w-0 gap-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 text-sm wrap-anywhere">
      {group.rows.map((row) => (
        <div key={row.id}>
          <dt className="text-xs text-secondary-wh40k">
            {SUBJECT_LABELS[row.subject_type]}
          </dt>
          <dd className="font-medium text-primary-wh40k">
            {row.subject_value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function RecordRow({
  group,
  disabled,
  onLift
}: {
  group: BanGroup
  disabled: boolean
  onLift: () => void
}) {
  const [open, setOpen] = useState(false)
  const detail = useId()
  const View = open ? EyeOff : Eye
  const live = group.status === 'active'
  const expired = group.status === 'expired'
  return (
    <li className="min-w-0 space-y-2 p-(--kit-pad) text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary-wh40k">
        <Chip tone={live ? 'bad' : expired ? 'warn' : 'neutral'}>
          {live ? 'Active' : expired ? 'Expired' : 'Lifted'}
        </Chip>
        <span id={detail + '-time'}>
          Banned {formatBanDate(group.bannedAt)}
        </span>
        {group.expiresAt && !group.liftedAt ? (
          <span>
            {expired ? 'Expired' : 'Expires'} {formatBanDate(group.expiresAt)}
          </span>
        ) : live ? (
          <span>Until lifted</span>
        ) : null}
      </div>
      <p id={detail} className="font-medium whitespace-pre-wrap wrap-anywhere">
        {group.reason || 'No reason recorded'}
      </p>
      {group.liftedAt && (
        <div className="space-y-1 text-secondary-wh40k">
          <p className="text-xs">Lifted {formatBanDate(group.liftedAt)}</p>
          {group.liftReason && (
            <p className="whitespace-pre-wrap wrap-anywhere">
              {group.liftReason}
            </p>
          )}
        </div>
      )}
      {open && <IdentifierList group={group} />}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-describedby={detail + '-time ' + detail}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 font-medium hover:bg-(--hover-bg)"
          onClick={() => setOpen((value) => !value)}
        >
          <View className="size-4 shrink-0" aria-hidden="true" />
          {open ? 'Hide' : 'Show'} {identifiers(group.rows.length)}
        </button>
        {live && (
          <Button
            variant="outline"
            className="min-h-11 px-2! text-sm"
            disabled={disabled}
            aria-describedby={detail + '-time ' + detail}
            onClick={onLift}
          >
            Lift ban
          </Button>
        )}
      </div>
    </li>
  )
}

function LiftReview({
  group,
  onCancel,
  onLift,
  busy
}: {
  group: BanGroup
  onCancel: () => void
  onLift: (reason: string) => void
  busy: boolean
}) {
  const [reason, setReason] = useState('')
  return (
    <ConfirmDialog
      open
      title="Lift this ban?"
      tone="warning"
      busy={busy}
      busyLabel="Checking status…"
      onConfirm={() => onLift(reason)}
      onCancel={onCancel}
      confirmLabel="Confirm lift"
      description={
        <div className="space-y-2">
          <p>
            Lift this restriction for all listed identifiers. Other bans can
            still block access.
          </p>
          <p className="whitespace-pre-wrap font-medium text-primary-wh40k">
            {group.reason || 'No reason recorded'}
          </p>
          <IdentifierList group={group} />
        </div>
      }
    >
      <label className="block space-y-1 text-sm font-medium">
        Reason for lifting
        <textarea
          className="block w-full min-h-16 rounded-lg border border-(--card-border) bg-(--input-bg) p-2 text-base sm:text-sm"
          rows={2}
          disabled={busy}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional note for the record"
        />
      </label>
    </ConfirmDialog>
  )
}

function Ledger({ onLifted }: { onLifted: (message: string) => void }) {
  const {
    data,
    failed,
    stale,
    refresh,
    pending,
    warning,
    review,
    setReview,
    update,
    feedback,
    groups
  } = useBanLedger(onLifted)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const [history, setHistory] = useState(false)
  const active = groups.filter((group) => group.status === 'active')
  const scope = history ? groups : active
  const term = query.trim().toLowerCase()
  const visible = term
    ? scope.filter((group) =>
        [
          group.reason,
          group.liftReason,
          group.status,
          ...group.rows.flatMap((row) => [
            row.subject_value,
            SUBJECT_LABELS[row.subject_type]
          ])
        ].some((value) => value?.toLowerCase().includes(term))
      )
    : scope

  return (
    <div className="space-y-(--kit-gap)">
      <Panel flush>
        <div className="space-y-2 p-(--kit-pad)">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto flex flex-wrap items-center gap-2 text-base font-semibold">
              <ShieldOff
                aria-hidden="true"
                className="size-5 text-(--accent)"
              />
              Banned users
              {data && !stale && <Chip>{active.length} active</Chip>}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                className="min-h-11 gap-2 px-3! text-sm"
                aria-pressed={history}
                disabled={!!pending}
                onClick={() => setHistory((show) => !show)}
              >
                <History className="size-4 shrink-0" aria-hidden="true" />
                {history ? 'Hide history' : 'Show history'}
              </Button>
              <Button
                variant="ghost"
                className="size-11 min-h-11 px-0!"
                aria-label="Refresh"
                onClick={refresh}
                disabled={!!pending}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          {data && (scope.length > 0 || query || history) && (
            <FilterBar
              inlineSearch
              search={
                <div className="relative min-w-0 flex-[1_1_13rem]">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                  />
                  <Input
                    ref={search}
                    type="search"
                    aria-label="Search bans"
                    className="min-h-11 pl-9! text-base placeholder:opacity-100! sm:text-sm"
                    value={query}
                    autoComplete="off"
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Identifier, status or reason"
                  />
                </div>
              }
              activeCount={query ? 1 : 0}
              onReset={() => {
                setQuery('')
                search.current?.focus()
              }}
              resultCount={
                history || term
                  ? `${visible.length} of ${scope.length} ${history ? 'loaded' : 'active'} bans`
                  : undefined
              }
            />
          )}
          {history && data?.next && (
            <p className="text-xs text-secondary-wh40k">
              Search covers the records loaded so far. Older pages may include
              more identifiers for the same ban.
            </p>
          )}
        </div>
      </Panel>
      {warning && (
        <div tabIndex={-1} ref={feedback} className="rounded-lg">
          <InlineAlert role="alert" tone="warning" title={warning} />
        </div>
      )}
      {failed ? (
        <InlineAlert role="alert" tone="warning" title="Could not load bans.">
          <Button
            variant="outline"
            className="mt-2 min-h-11 text-sm"
            onClick={refresh}
          >
            Try again
          </Button>
        </InlineAlert>
      ) : !data ? (
        <p role="status" className="py-3 text-sm text-secondary-wh40k">
          Loading bans…
        </p>
      ) : (
        <>
          {visible.length === 0 ? (
            <Panel>
              <p role="status" className="text-sm">
                {term
                  ? 'No matching bans in these records.'
                  : history
                    ? 'No bans recorded.'
                    : 'No active bans.'}
              </p>
            </Panel>
          ) : (
            <Panel flush>
              <ul
                aria-label="Ban records"
                className="divide-y divide-(--card-border)"
              >
                {visible.map((group) => (
                  <RecordRow
                    key={group.id}
                    group={group}
                    disabled={!!pending || stale}
                    onLift={() => setReview(group)}
                  />
                ))}
              </ul>
            </Panel>
          )}
          {history && data.next && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                className="min-h-11 text-sm"
                disabled={!!pending || stale}
                onClick={() => void update('more')}
              >
                {pending === 'more'
                  ? 'Loading older history…'
                  : 'Load older history'}
              </Button>
            </div>
          )}
        </>
      )}
      {review && (
        <LiftReview
          group={review}
          busy={pending === 'lift'}
          onCancel={() => setReview(null)}
          onLift={(reason) => void update('lift', reason)}
        />
      )}
    </div>
  )
}

export function BannedUsersTab({
  refreshToken,
  onLifted
}: {
  refreshToken: number
  onLifted: (message: string) => void
}) {
  return <Ledger key={refreshToken} onLifted={onLifted} />
}
