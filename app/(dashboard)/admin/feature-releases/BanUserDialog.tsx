'use client'

import { useId, useRef, useState } from 'react'
import { Ban, CheckSquare, Square } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { isRecord } from '@/app/lib/utils/coerce'
import type { BanSubjectType } from '@/app/lib/auth/user-bans'
import {
  formatBanDate,
  formatLocalDateTimeInputValue,
  identifiers,
  isSubject,
  SUBJECT_LABELS
} from './ban-ledger'
import type { UserResult } from './user-manager-shared'

interface Props {
  target: UserResult
  onClose: () => void
  onBanned: (message: string, partial?: boolean) => void
  onInspect?: () => void
}

// Each requested type can resolve to one or more identifiers. Count actual
// records and require the response to account for every requested type.
function outcome(data: unknown, types: Set<BanSubjectType>, name: string) {
  if (
    !isRecord(data) ||
    data.success !== true ||
    typeof data.ban_group_id !== 'string' ||
    !Array.isArray(data.bans) ||
    !data.bans.length ||
    !Array.isArray(data.unresolved)
  )
    return null
  const applied = new Set<BanSubjectType>()
  for (const row of data.bans) {
    if (
      !isRecord(row) ||
      row.ban_group_id !== data.ban_group_id ||
      !isSubject(row.subject_type) ||
      !types.has(row.subject_type)
    )
      return null
    applied.add(row.subject_type)
  }
  const missing: string[] = []
  for (const type of data.unresolved) {
    if (!isSubject(type) || !types.has(type) || applied.has(type)) return null
    missing.push(SUBJECT_LABELS[type])
    applied.add(type)
  }
  if (applied.size !== types.size) return null
  const message = 'Banned ' + name + ' across ' + identifiers(data.bans.length)
  return {
    message: missing.length
      ? message +
        '. Unavailable identifiers include ' +
        missing.join(', ') +
        '.'
      : message,
    partial: missing.length > 0
  }
}

export function BanUserDialog({ target, onClose, onBanned, onInspect }: Props) {
  const title = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const warning = useRef<HTMLDivElement>(null)
  const locked = useRef(false)
  const subjects = [
    ['user_id', target.user_id],
    ['email', target.email],
    ['discord_user_id', target.discord_user_id],
    ['player_id', target.player_id]
  ] as const
  const [selected, setSelected] = useState(
    () =>
      new Set<BanSubjectType>(
        subjects.flatMap(([type, value]) => (value ? [type] : []))
      )
  )
  const [reason, setReason] = useState('')
  const [expiry, setExpiry] = useState('')
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState(false)
  const [failure, setFailure] = useState('')
  const [invalid, setInvalid] = useState(false)
  const name = target.display_name || target.email || 'this account'
  const expires = expiry ? new Date(expiry) : null
  function toggle(type: BanSubjectType) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }
  function stage(next: boolean) {
    setReview(next)
    setFailure('')
    setInvalid(false)
    requestAnimationFrame(() => {
      heading.current?.focus()
      heading.current?.scrollIntoView?.({ block: 'start' })
    })
  }
  function valid() {
    if (
      expires &&
      (!Number.isFinite(expires.getTime()) ||
        expires.getTime() <= Date.now() ||
        formatLocalDateTimeInputValue(expires) !== expiry)
    ) {
      setInvalid(true)
      return false
    }
    return (
      !!target.user_id &&
      !target.is_app_admin &&
      selected.size > 0 &&
      reason.trim().length > 0 &&
      reason.trim().length <= 1000
    )
  }
  async function submit() {
    if (!valid() || !review || locked.current || failure) return
    locked.current = true
    setBusy(true)
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 30000)
    try {
      const response = await fetch('/api/admin/users/bans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          user_id: target.user_id,
          subject_types: [...selected],
          reason: reason.trim(),
          expires_at: expires?.toISOString() ?? null
        })
      })
      if (response.ok) {
        const result = outcome(await response.json(), selected, name)
        if (!result) throw new Error()
        if (result.partial) onBanned(result.message, true)
        else onBanned(result.message)
        return
      }
      if (response.status === 409)
        setFailure(
          'An identifier may already be banned or another change is in progress. Check the current bans.'
        )
      else if (response.status === 400 || response.status === 403)
        setFailure(
          'The ban was declined. Check account eligibility, the identifiers and the expiry.'
        )
      else throw new Error()
    } catch {
      setFailure(
        'Could not confirm the ban. Access may already be blocked. Check active bans before trying again.'
      )
    } finally {
      window.clearTimeout(timer)
      setBusy(false)
      locked.current = false
      requestAnimationFrame(() => {
        warning.current?.focus()
        warning.current?.scrollIntoView?.({ block: 'center' })
      })
    }
  }

  const disabled =
    busy ||
    !target.user_id ||
    target.is_app_admin ||
    !selected.size ||
    !reason.trim()
  const invalidDate = invalid && (
    <p role="alert" className="text-sm font-semibold">
      Choose a valid local time in the future or clear the expiry.
    </p>
  )
  return (
    <ModalShell
      size="md"
      titleId={title}
      contentClassName="space-y-3"
      onClose={busy ? undefined : onClose}
      closeOnBackdropClick={false}
    >
      <div className="space-y-1 wrap-anywhere">
        <h2
          id={title}
          className="flex scroll-mt-4 items-center gap-2 text-lg font-semibold"
          tabIndex={-1}
          ref={heading}
        >
          <Ban className="size-5 shrink-0 text-(--danger)" aria-hidden="true" />
          {review ? 'Review ban' : 'Ban user'}
        </h2>
        <p className="text-sm font-semibold">{name}</p>
        {review && !selected.has('email') && target.email && (
          <p className="text-sm text-secondary-wh40k">{target.email}</p>
        )}
      </div>
      {review ? (
        <div className="space-y-3 text-sm">
          <p>
            Block this account from using the app. Matching identifiers can also
            block other sign-ins.
          </p>
          <dl className="space-y-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 wrap-anywhere">
            {subjects.map(
              ([type, value]) =>
                selected.has(type) && (
                  <div key={type}>
                    <dt className="text-xs font-medium text-secondary-wh40k">
                      {SUBJECT_LABELS[type]}
                    </dt>
                    <dd>{value}</dd>
                  </div>
                )
            )}
            <div>
              <dt className="text-xs font-medium text-secondary-wh40k">
                Duration
              </dt>
              <dd className="font-semibold">
                {expires
                  ? formatBanDate(expires.toISOString())
                  : 'Until lifted'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-secondary-wh40k">
                Reason
              </dt>
              <dd className="whitespace-pre-wrap">{reason.trim()}</dd>
            </div>
          </dl>
          {selected.has('discord_user_id') && (
            <p className="text-xs text-secondary-wh40k">
              All current Discord identifiers for this account will be checked.
              More than one can match.
            </p>
          )}
          {invalidDate}
          {failure && (
            <div ref={warning} tabIndex={-1}>
              <InlineAlert tone="warning" role="alert" title={failure} />
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              className="min-h-11 text-sm"
              disabled={busy}
              onClick={() => stage(false)}
            >
              Edit ban
            </Button>
            {failure ? (
              onInspect && (
                <Button className="min-h-11 text-sm" onClick={onInspect}>
                  View bans
                </Button>
              )
            ) : (
              <Button
                variant="danger"
                className="min-h-11 text-sm"
                disabled={disabled || invalid}
                onClick={() => void submit()}
              >
                {busy ? 'Applying ban…' : 'Ban user'}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-semibold">
              Block matches on future sign-ins
            </legend>
            <div className="grid gap-1.5 min-[530px]:grid-cols-2">
              {subjects.map(([type, value]) => (
                <label
                  key={type}
                  className={`flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) pr-2 py-1 ${value ? 'cursor-pointer hover:bg-(--hover-bg)' : 'bg-(--bg-secondary)'}`}
                >
                  <span className="relative grid size-11 shrink-0 place-items-center rounded-lg focus-within:ring-2 focus-within:ring-(--accent)">
                    <input
                      type="checkbox"
                      className="absolute inset-0 size-11 cursor-pointer opacity-0"
                      aria-label={SUBJECT_LABELS[type]}
                      checked={selected.has(type)}
                      disabled={!value}
                      onChange={() => toggle(type)}
                    />
                    {selected.has(type) ? (
                      <CheckSquare
                        className="pointer-events-none size-5 text-(--accent)"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="pointer-events-none size-5 text-secondary-wh40k"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <span className="min-w-0 text-sm wrap-anywhere">
                    <span className="block font-medium">
                      {SUBJECT_LABELS[type]}
                    </span>
                    <span className="block text-xs text-secondary-wh40k">
                      {value || 'Not linked to this account'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block space-y-1 text-sm font-medium">
            Reason
            <textarea
              className="block min-h-16 w-full rounded-lg border border-(--card-border) bg-(--input-bg) p-2 text-base sm:text-sm"
              maxLength={1000}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="space-y-1">
            <label htmlFor={title + '-expiry'} className="text-sm font-medium">
              Expires at
            </label>
            <input
              type="datetime-local"
              className="block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm"
              min={formatLocalDateTimeInputValue(new Date(Date.now() + 60000))}
              id={title + '-expiry'}
              aria-invalid={invalid}
              value={expiry}
              onChange={(e) => {
                setInvalid(false)
                setExpiry(e.target.value)
              }}
            />
            <p className="text-xs text-secondary-wh40k">
              Local time. Leave blank for no expiry.
            </p>
            {invalidDate}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              className="min-h-11 text-sm"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              className="min-h-11 text-sm"
              disabled={disabled}
              onClick={() => {
                if (valid()) stage(true)
              }}
            >
              Review ban
            </Button>
          </div>
        </>
      )}
    </ModalShell>
  )
}
