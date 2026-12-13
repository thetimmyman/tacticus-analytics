'use client'

import { useState, useId, useRef, useEffect, useTransition } from 'react'
import { Button, Chip } from '@tacticus/ui-kit'
import { useRouter } from 'next/navigation'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { formatRelativeTime } from '@/app/lib/utils/date-format'
import { DesktopCredentialGuide } from '@/app/components/navigation/DesktopCredentialGuide'

interface ReweaveLinkProps {
  onEditingChange?: (editing: boolean) => void
  unavailable?: boolean
  hasKey: boolean
  /** False once Tacticus has rejected the stored key repeatedly. */
  keyValid: boolean
  lastVerified: string | null
}

export function ReweaveLink({
  onEditingChange,
  hasKey: present,
  unavailable = false,
  keyValid: valid,
  lastVerified
}: ReweaveLinkProps) {
  // The mutation can finish before the refreshed server props arrive.
  const baseline = [present, valid, lastVerified].join('/')
  const [confirmed, confirm] = useState<{ baseline: string; linked: boolean }>()
  const justSaved =
    confirmed?.baseline === baseline ? confirmed.linked : undefined
  const hasKey = justSaved ?? present
  const keyValid = justSaved ?? valid
  const fieldId = useId()
  const field = useRef<HTMLInputElement>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const cancelRemoval = useRef<HTMLButtonElement>(null)
  const unlinkButton = useRef<HTMLButtonElement>(null)
  const restore = useRef<'open' | 'unlink' | null>(null)
  const [refreshing, transition] = useTransition()
  const hasMounted = useHasMounted()
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    onEditingChange?.(!unavailable && (showForm || confirmUnlink))
  }, [showForm, confirmUnlink, unavailable, onEditingChange])

  useEffect(() => {
    if (showForm) field.current?.focus()
    else if (confirmUnlink) cancelRemoval.current?.focus()
    else if (restore.current) {
      const node =
        restore.current === 'open' ? openButton.current : unlinkButton.current
      node?.focus()
      restore.current = null
    }
  }, [showForm, confirmUnlink])

  function close() {
    if (saving || unlinking) return
    setApiKey('')
    setError(null)
    setConfirmUnlink(false)
    setShowForm(false)
  }
  const verifiedDisplay =
    justSaved != null || !lastVerified || !hasKey
      ? null
      : !hasMounted
        ? '—'
        : `Last verified ${formatRelativeTime(lastVerified, Date.now())}`

  async function handleSave() {
    if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop') return
    if (saving || !apiKey.trim()) return
    setSaving(true)
    setError(null)
    setSuccess(null)

    try {
      const res = await fetch('/api/player-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() })
      })
      const data = await res.json()

      if (!res.ok) {
        setError(
          data.error?.message || data.message || 'Failed to save API key'
        )
        return
      }

      confirm({ baseline, linked: true })
      setSuccess(
        data.playerName
          ? 'Key verified and saved for ' + data.playerName + '.'
          : 'Key verified and saved.'
      )
      setApiKey('')
      setShowForm(false)
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleUnlink() {
    if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop') return
    if (unlinking) return
    setUnlinking(true)
    setError(null)
    setSuccess(null)

    try {
      const res = await fetch('/api/player-api-key', { method: 'DELETE' })
      const data = await res.json()

      if (!res.ok) {
        setError(
          data.error?.message || data.message || 'Failed to remove API key'
        )
        return
      }

      restore.current = 'open'
      confirm({ baseline, linked: false })
      setSuccess('API key removed.')
      setConfirmUnlink(false)
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setUnlinking(false)
    }
  }

  if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop')
    return <DesktopCredentialGuide />

  if (unavailable)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-sm">
          Could not check your API key status.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 text-sm"
          loading={refreshing}
          loadingText="Checking…"
          onClick={() => transition(() => router.refresh())}
        >
          Try again
        </Button>
      </div>
    )
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 space-y-1">
          <Chip
            className="text-xs"
            tone={!hasKey ? 'neutral' : keyValid ? 'good' : 'warn'}
          >
            {!hasKey
              ? 'Not Configured'
              : keyValid
                ? 'Configured'
                : 'Rejected by Tacticus'}
          </Chip>
          {verifiedDisplay && (
            <p className="text-xs text-secondary-wh40k">{verifiedDisplay}</p>
          )}
        </div>
        {!showForm && !confirmUnlink && (
          <div className="flex flex-wrap gap-1.5">
            <Button
              ref={openButton}
              type="button"
              variant={hasKey && keyValid ? 'outline' : 'default'}
              className="min-h-11 px-3 text-sm"
              onClick={() => {
                restore.current = 'open'
                setSuccess(null)
                setError(null)
                setShowForm(true)
              }}
            >
              {hasKey ? 'Replace API key' : 'Link API key'}
            </Button>
            {hasKey && (
              <Button
                ref={unlinkButton}
                type="button"
                className="min-h-11 px-3 text-sm"
                variant="ghost"
                onClick={() => {
                  restore.current = 'unlink'
                  setError(null)
                  setSuccess(null)
                  setConfirmUnlink(true)
                }}
              >
                Unlink
              </Button>
            )}
          </div>
        )}
      </div>
      {showForm && (
        <div className="space-y-2">
          <p id={fieldId + '-hint'} className="text-sm text-secondary-wh40k">
            {hasKey
              ? 'Your current key stays in place until Tacticus accepts the replacement.'
              : 'Tacticus checks the key before it is saved.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={field}
              id={fieldId}
              aria-label="Tacticus API key"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={fieldId + '-hint'}
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value)
                setError(null)
              }}
              placeholder="Paste your API key"
              disabled={saving}
              className="min-h-11 min-w-0 flex-1 basis-56 rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base sm:text-sm"
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void handleSave()
                }
                if (event.key === 'Escape') {
                  event.preventDefault()
                  close()
                }
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="min-h-11 text-sm"
                disabled={!apiKey.trim() || saving}
                loading={saving}
                loadingText="Checking…"
                onClick={handleSave}
              >
                Verify and save
              </Button>
              <Button
                type="button"
                className="min-h-11 text-sm"
                variant="outline"
                disabled={saving}
                onClick={close}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
      {confirmUnlink && (
        <div className="space-y-2">
          <p className="text-sm" id={fieldId + '-remove'}>
            Remove this key? Personal sync will need a new key.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              ref={cancelRemoval}
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              aria-describedby={fieldId + '-remove'}
              disabled={unlinking}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              className="min-h-11 text-sm"
              disabled={unlinking}
              loading={unlinking}
              loadingText="Removing…"
              onClick={handleUnlink}
            >
              Unlink key
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="text-sm rounded-lg border border-(--card-border) bg-(--error-bg) p-2 text-primary-wh40k wrap-anywhere"
        >
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-sm text-primary-wh40k wrap-anywhere">
          {success}
        </p>
      )}
    </div>
  )
}
