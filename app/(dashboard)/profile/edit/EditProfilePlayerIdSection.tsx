'use client'

import { useState, type FormEvent, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRightLeft, CheckCircle2, CircleAlert } from 'lucide-react'
import { Button, CopyableId, Panel } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import { inputStyle } from './EditProfileCoreFields'

export function EditProfilePlayerIdSection({
  playerId,
  disabled,
  draftPending
}: {
  playerId: string
  disabled: boolean
  draftPending: boolean
}) {
  const [open, setOpen] = useState(false)
  const [visible, setVisible] = useState(false)
  return (
    <Panel title="Player ID" headingLevel={2}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 px-2 text-sm"
          aria-expanded={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? 'Hide player ID' : 'Show player ID'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 gap-2 text-sm"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          <ArrowRightLeft aria-hidden className="size-4" />
          Change player ID
        </Button>
      </div>
      {visible && (
        <div className="mt-1">
          <CopyableId
            label="player ID"
            className="max-w-full [&_button]:min-h-11 [&_button]:min-w-11"
            maxChars={playerId.length}
            value={playerId}
          />
        </div>
      )}
      <p className="mt-2 text-sm text-secondary-wh40k">
        {draftPending
          ? 'Save or discard preferences before moving this profile.'
          : 'You can move your profile to another account once every 7 days.'}
      </p>
      {open && <Transfer playerId={playerId} close={() => setOpen(false)} />}
    </Panel>
  )
}

type Outcome = 'moved' | 'missing-key' | 'unchanged' | 'check-key'
function Transfer({
  playerId,
  close
}: {
  playerId: string
  close: () => void
}) {
  const router = useRouter()
  const [player, setPlayer] = useState('')
  const [key, setKey] = useState('')
  const [review, setReview] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const idRef = useRef<HTMLInputElement>(null)
  const proofRef = useRef<HTMLInputElement>(null)
  const newPlayerId = player.trim()
  const apiKey = key.trim()
  const focusTitle = () =>
    requestAnimationFrame(() => document.getElementById('move-title')?.focus())
  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (newPlayerId.length < 3 || newPlayerId === playerId) {
      setError(
        newPlayerId === playerId
          ? 'This is your current player ID.'
          : 'Enter a player ID with at least 3 characters.'
      )
      idRef.current?.focus()
      return
    }
    if (!apiKey) {
      setError('Enter an API key from your new account with Guild access.')
      proofRef.current?.focus()
      return
    }
    setError('')
    setReview(true)
    focusTitle()
  }
  async function submit() {
    if (
      sending ||
      outcome ||
      !review ||
      !newPlayerId ||
      !apiKey ||
      process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop'
    )
      return
    setSending(true)
    const fallback =
      'We couldn’t confirm the change. Check your profile before trying again.'
    try {
      const response = await fetch('/api/profile/change-player-id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPlayerId, apiKey })
      })
      const result = await response.json()
      if (!response.ok || result?.success !== true) {
        setError(extractErrorMessage(result, fallback))
        return
      }
      setOutcome(
        result.status === 'unchanged'
          ? 'unchanged'
          : result.apiKeyStored === true
            ? 'moved'
            : result.apiKeyStored === false
              ? 'missing-key'
              : 'check-key'
      )
    } catch {
      setError(fallback)
    } finally {
      setSending(false)
      setKey('')
      setReview(false)
      focusTitle()
    }
  }

  function finish() {
    router.push('/profile#api-key')
    router.refresh()
  }
  const needsKey = outcome === 'missing-key'

  return (
    <ModalShell
      size="sm"
      titleId="move-title"
      showCloseButton={false}
      onClose={sending ? undefined : outcome ? finish : close}
      closeOnBackdropClick={false}
    >
      <div className="space-y-3 text-sm text-primary-wh40k">
        <h2 id="move-title" tabIndex={-1} className="text-lg font-semibold">
          {outcome
            ? outcome === 'unchanged'
              ? 'Player ID already current'
              : 'Player ID changed'
            : review
              ? 'Review player ID change'
              : 'Change player ID'}
        </h2>
        {outcome ? (
          <div className="space-y-4">
            <div
              role={needsKey ? 'alert' : 'status'}
              className="flex items-start gap-2"
            >
              {needsKey ? (
                <CircleAlert aria-hidden className="size-5 shrink-0" />
              ) : (
                <CheckCircle2 aria-hidden className="size-5 shrink-0" />
              )}
              <p>
                {needsKey
                  ? 'Your profile moved. Your API key was not saved. Add the key in your profile to resume syncing.'
                  : outcome === 'moved'
                    ? 'Your profile moved and the new account’s API key was saved.'
                    : outcome === 'unchanged'
                      ? 'That player ID is already linked. Check your key in your profile.'
                      : 'Your profile moved. Check the API key status in your profile.'}
              </p>
            </div>
            <Link
              href="/profile#api-key"
              onNavigate={(event) => {
                event.preventDefault()
                finish()
              }}
              className="inline-flex min-h-11 items-center rounded-lg bg-accent-wh40k px-4 font-semibold text-on-accent-wh40k"
            >
              {needsKey ? 'Add API key' : 'View profile'}
            </Link>
          </div>
        ) : review ? (
          <>
            <dl className="grid gap-3 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3">
              <div>
                <dt className="text-xs text-secondary-wh40k">
                  Current player ID
                </dt>
                <dd className="font-mono wrap-anywhere">{playerId}</dd>
              </div>
              <div>
                <dt className="text-xs text-secondary-wh40k">New player ID</dt>
                <dd className="font-mono font-semibold wrap-anywhere">
                  {newPlayerId}
                </dd>
              </div>
            </dl>
            <p>
              You’re moving this profile and replacing its API key. You’ll need
              to wait 7 days before moving again.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 text-sm"
                disabled={sending}
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                disabled={sending}
                onClick={() => {
                  setReview(false)
                  requestAnimationFrame(() => idRef.current?.focus())
                }}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="danger"
                className="min-h-11 text-sm"
                loading={sending}
                loadingText="Moving…"
                onClick={submit}
              >
                Confirm change
              </Button>
            </div>
          </>
        ) : (
          <form method="post" onSubmit={check} noValidate className="space-y-3">
            <p className="text-secondary-wh40k">
              Use an account on a synced guild roster and a key from that
              account with{' '}
              <strong className="text-primary-wh40k">Guild access</strong>. For
              a move within the same guild, contact support.
            </p>
            <div>
              <label htmlFor="move-player" className="mb-1 block font-semibold">
                New player ID
              </label>
              <input
                ref={idRef}
                id="move-player"
                type="text"
                className={inputStyle}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                value={player}
                onChange={(e) => {
                  setPlayer(e.target.value)
                  setError('')
                }}
              />
            </div>
            <div>
              <label htmlFor="move-key" className="mb-1 block font-semibold">
                New account API key
              </label>
              <input
                ref={proofRef}
                id="move-key"
                type="password"
                className={inputStyle}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                value={key}
                onChange={(e) => {
                  setKey(e.target.value)
                  setError('')
                }}
              />
            </div>
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-(--error-bg) p-2 wrap-anywhere"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 px-3 text-sm"
                onClick={close}
              >
                Cancel
              </Button>
              <Button type="submit" className="min-h-11 px-3 text-sm">
                Review change
              </Button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  )
}
