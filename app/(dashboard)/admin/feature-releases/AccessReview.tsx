'use client'

import { useRef, useState } from 'react'
import { Button, Input } from '@tacticus/ui-kit'
import { ShieldCheck } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { isRecord } from '@/app/lib/utils/coerce'
import type { RoleType } from './user-manager-shared'
import type { DirectoryUser } from './useAdminDirectory'

const levels = {
  alpha_tester: {
    label: 'Alpha tester',
    name: 'Alpha',
    detail: 'Try features in alpha testing.'
  },
  beta_tester: {
    label: 'Beta tester',
    name: 'Beta',
    detail: 'Try features in beta testing.'
  },
  admin: {
    label: 'App admin',
    name: 'Admin',
    detail: 'Manage users, app settings and homepage content across all guilds.'
  }
}
type Action = 'add' | 'remove'
export interface AccessNotice {
  warning: boolean
  message: string
}

function skipped(user: DirectoryUser, type: RoleType, action: Action) {
  if (type === 'admin') {
    if (user.is_self && action === 'remove') return 'Your own account'
    if (user.source !== 'player_mapping') return 'Needs a player profile'
  }
  // The bulk endpoint does not change the expiry of an existing grant.
  if (user.expired?.includes(type))
    return (
      'Remove the expired entry in ' +
      levels[type].label.toLowerCase() +
      's first'
    )
  const assigned =
    type === 'admin'
      ? user.is_app_admin
      : type === 'alpha_tester'
        ? user.is_alpha_tester
        : user.is_beta_tester
  if (assigned && action === 'add') return 'Already granted'
  if (!assigned && action === 'remove') return 'No access to remove'
  return null
}

const unknownResult = {
  warning: true,
  message: 'Could not confirm the changes. Check access before trying again.'
}

function describeResult(
  result: unknown,
  total: number,
  level: string,
  grant: boolean
): AccessNotice {
  if (
    !isRecord(result) ||
    result.totalProcessed !== total ||
    typeof result.successCount !== 'number' ||
    !Number.isInteger(result.successCount) ||
    result.successCount < 0 ||
    result.successCount > total ||
    result.errorCount !== total - result.successCount
  )
    return unknownResult
  if (result.successCount !== total) {
    return {
      warning: true,
      message: `${result.successCount} of ${total} changes confirmed. Check ${level.toLowerCase()} access before trying again.`
    }
  }
  if (result.success !== true) return unknownResult
  return {
    warning: false,
    message: `${level} access ${grant ? 'granted to' : 'removed from'} ${total} ${total === 1 ? 'account' : 'accounts'}.`
  }
}

export function AccessReview({
  users,
  onClose,
  onResult
}: {
  users: DirectoryUser[]
  onClose: () => void
  onResult: (notice: AccessNotice) => void
}) {
  const [type, setType] = useState<RoleType>('alpha_tester')
  const [action, setAction] = useState<Action>('add')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const grant = action === 'add'
  const level = levels[type]
  const showNotes = grant && type !== 'admin'
  const targets = users.flatMap((user) =>
    !skipped(user, type, action) && user.user_id ? [user.user_id] : []
  )
  const confirmLabel =
    (grant ? 'Grant ' : 'Remove ') + level.name.toLowerCase() + ' access'
  const field =
    'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:text-sm'
  async function submit() {
    if (locked.current || !targets.length) return
    locked.current = true
    setBusy(true)
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 30000)
    let notice = unknownResult
    try {
      const response = await fetch('/api/admin/users/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          action,
          role_type: type,
          user_ids: targets,
          notes: showNotes ? notes.trim() || null : null
        })
      })
      if (response.ok)
        notice = describeResult(
          await response.json(),
          targets.length,
          level.name,
          grant
        )
      else if (response.status === 409)
        notice = {
          warning: true,
          message:
            'Access could not be changed. Check bans and current roles before trying again.'
        }
    } catch {
      // The server may have applied a change before the connection closed.
    } finally {
      window.clearTimeout(timer)
    }
    onResult(notice)
  }
  return (
    <ModalShell
      ariaLabel="Review access"
      size="md"
      onClose={busy ? undefined : onClose}
      showCloseButton={false}
      closeOnBackdropClick={false}
    >
      <div className="flex items-center gap-2">
        <ShieldCheck
          className="size-5 shrink-0 text-(--accent)"
          aria-hidden="true"
        />
        <h2 className="text-lg font-semibold text-primary-wh40k">
          Review access
        </h2>
      </div>
      <div className="grid gap-2 min-[380px]:grid-cols-[2fr_3fr]">
        <label className="min-w-0 space-y-1 text-sm font-medium">
          Action
          <select
            className={field}
            disabled={busy}
            value={action}
            onChange={(event) => setAction(event.target.value as Action)}
          >
            <option value="add">Grant</option>
            <option value="remove">Remove</option>
          </select>
        </label>
        <label className="min-w-0 space-y-1 text-sm font-medium">
          Access level
          <select
            className={field}
            disabled={busy}
            value={type}
            onChange={(event) => setType(event.target.value as RoleType)}
          >
            {Object.entries(levels).map(([key, value]) => (
              <option key={key} value={key}>
                {value.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-sm text-secondary-wh40k">
        <strong className="text-primary-wh40k">
          {level.label} permissions.{' '}
        </strong>
        {level.detail}
      </p>
      {showNotes && (
        <label className="block space-y-1 text-sm font-medium">
          Notes
          <Input
            className="min-h-11 text-base sm:text-sm"
            value={notes}
            autoComplete="off"
            disabled={busy}
            placeholder="Optional note for these grants"
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      )}
      <ul
        aria-label="Selected accounts"
        className="divide-y divide-(--card-border) rounded-lg border border-(--card-border) text-sm"
      >
        {users.map((user) => {
          const reason = skipped(user, type, action)
          return (
            <li
              key={user.user_id}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2"
            >
              <div className="min-w-0 flex-[1_1_10rem] wrap-anywhere">
                <strong>
                  {user.display_name || user.username || 'Account'}
                </strong>
                <p className="text-xs text-secondary-wh40k">
                  {user.email || user.discord_username || 'No email available'}
                </p>
              </div>
              <span
                className={
                  reason ? 'text-xs text-secondary-wh40k' : 'text-xs font-bold'
                }
              >
                {reason || confirmLabel}
              </span>
            </li>
          )
        })}
      </ul>
      <p role="status" className="text-sm font-semibold text-primary-wh40k">
        {targets.length === 0
          ? 'No changes to apply.'
          : `${targets.length} of ${users.length} selected ${users.length === 1 ? 'account' : 'accounts'} will change.`}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          className="min-h-11 text-sm"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          className="min-h-11 text-sm"
          variant={grant && type !== 'admin' ? 'default' : 'danger'}
          disabled={busy || !targets.length}
          onClick={() => void submit()}
        >
          {busy ? 'Updating access…' : confirmLabel}
        </Button>
      </div>
    </ModalShell>
  )
}
