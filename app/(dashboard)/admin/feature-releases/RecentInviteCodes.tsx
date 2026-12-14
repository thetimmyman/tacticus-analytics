'use client'

import type { ReactNode } from 'react'
import { Button, Chip, DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import {
  codeState,
  inviteDate,
  type Invitation,
  type InviteCode
} from './admin-invites'
import { useInviteFilters } from './InviteFilters'

export function RecentInviteCodes({
  codes,
  open,
  now,
  fallback
}: {
  codes: InviteCode[]
  fallback?: ReactNode
  open: (action: Invitation) => void
  now: number
}) {
  const state = (item: InviteCode) => codeState(item, now)
  const statuses = ['Active', 'Used', 'Expired', 'Revoked']
  if (codes.some((item) => state(item) === 'Unavailable'))
    statuses.push('Unavailable')
  const { rows, filters } = useInviteFilters(
    codes,
    state,
    20,
    'invite history',
    statuses
  )
  if (fallback) return fallback
  if (!codes.length)
    return (
      <p className="text-sm text-secondary-wh40k">
        No invites have been issued for this guild.
      </p>
    )
  function code(item: InviteCode) {
    const value = item.code
    if (!value || state(item) !== 'Active')
      return <span className="text-xs text-secondary-wh40k">Redacted</span>
    return (
      <Button
        variant="outline"
        aria-label={
          'View code for ' +
          item.display_name +
          ' · ' +
          inviteDate(item.created_at)
        }
        className="min-h-11 text-sm"
        onClick={() =>
          open({
            kind: 'view',
            invite: {
              name: item.display_name,
              detail: 'Created ' + inviteDate(item.created_at),
              code: value,
              expires_at: item.expires_at
            }
          })
        }
      >
        View code
      </Button>
    )
  }
  function player(item: InviteCode) {
    return (
      <div className="min-w-0 text-left wrap-anywhere whitespace-normal">
        <strong className="block text-sm">{item.display_name}</strong>
      </div>
    )
  }
  function status(item: InviteCode) {
    const status = state(item)
    const date = item.used_at ?? item.revoked_at ?? item.expires_at
    return (
      <div className="space-y-1 text-left">
        <Chip
          tone={
            status === 'Active'
              ? 'accent'
              : status === 'Used'
                ? 'good'
                : 'neutral'
          }
        >
          {status}
        </Chip>
        <p className="text-xs whitespace-normal text-secondary-wh40k">
          {status === 'Active'
            ? 'Expires '
            : status === 'Unavailable'
              ? 'Expiry '
              : ''}
          {inviteDate(date)}
        </p>
      </div>
    )
  }
  function revoke(item: InviteCode) {
    return state(item) === 'Active' ? (
      <Button
        variant="ghost"
        aria-label={
          'Revoke invite code for ' +
          item.display_name +
          ' · ' +
          inviteDate(item.created_at)
        }
        className="min-h-11 text-sm"
        onClick={() => open({ kind: 'revoke', target: item })}
      >
        Revoke
      </Button>
    ) : null
  }
  const columns: DataTableColumn<InviteCode>[] = [
    { key: 'code', header: 'Code', render: code, sortable: false },
    {
      key: 'player',
      header: 'Player',
      render: player,
      rowHeader: true,
      sortable: false
    },
    { key: 'status', header: 'Status', render: status, sortable: false },
    {
      key: 'created',
      header: 'Created',
      render: (item) => (
        <time
          className="text-xs whitespace-normal text-secondary-wh40k"
          dateTime={item.created_at}
        >
          {inviteDate(item.created_at)}
        </time>
      ),
      sortable: false
    },
    {
      key: 'revoke',
      header: '',
      render: revoke,
      sortable: false,
      align: 'right'
    }
  ]
  return (
    <div className="space-y-(--kit-gap)">
      {filters}
      {!rows.length ? (
        <p role="status" className="text-sm">
          No invites match these filters.
        </p>
      ) : (
        <DataTable
          aria-label="Recent invite codes"
          columns={columns}
          rows={rows}
          rowKey={(item) => item.id}
          tableFrom="lg"
          mobileCard={(item) => (
            <div className="space-y-1.5">
              {player(item)}
              {status(item)}
              <p className="text-xs text-secondary-wh40k">
                Created {inviteDate(item.created_at)}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-1">
                {code(item)}
                {revoke(item)}
              </div>
            </div>
          )}
        />
      )}
    </div>
  )
}
