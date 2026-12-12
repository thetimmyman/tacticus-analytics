'use client'

import { useState, useId, useRef } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { Button, CopyableId, Input } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { MemberName } from '@/app/components/ui/MemberName'
import type { BaseModalProps } from './types'

type InviteCodeModalProps = Omit<BaseModalProps, 'onMemberUpdate'>

export function InviteCodeModal({ member, onClose }: InviteCodeModalProps) {
  const hasMounted = useHasMounted()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generatedCode, setGeneratedCode] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const titleId = useId()
  const [failedCopy, setFailedCopy] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  const handleGenerate = async () => {
    if (loading) return
    setLoading(true)
    setError(null)

    try {
      const response = await fetch('/api/guild/invite-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player_id: member.player_id,
          display_name: member.display_name,
          guild_code: member.guild_code,
          expires_hours: 72
        })
      })

      const data = await response.json()

      if (!response.ok || typeof data?.code !== 'string' || !data.code.trim()) {
        const errorMsg =
          typeof data?.error === 'object' ? data?.error?.message : data?.error
        setError(errorMsg || 'Failed to generate invite code')
        return
      }

      setGeneratedCode(data.code)
      setExpiresAt(data.expires_at)
    } catch {
      setError('Failed to generate invite code')
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async () => {
    if (!generatedCode) return

    const inviteUrl = `${window.location.origin}/onboarding/claim?code=${generatedCode}`

    try {
      await navigator.clipboard.writeText(inviteUrl)
      setFailedCopy(false)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      field.current?.focus()
      field.current?.select()
      setCopied(false)
      setFailedCopy(true)
    }
  }

  const handleClose = () => {
    setGeneratedCode(null)
    setExpiresAt(null)
    setError(null)
    setCopied(false)
    onClose()
  }

  return (
    <ModalShell
      size="sm"
      onClose={loading ? undefined : handleClose}
      contentClassName="wrap-anywhere [&_button]:min-h-11"
      titleId={titleId}
    >
      <h3 id={titleId} className="text-lg font-semibold text-primary-wh40k">
        Invite Code · <MemberName value={member.display_name} />
      </h3>
      <div className="space-y-4">
        {!generatedCode ? (
          <>
            <p className="text-sm text-secondary-wh40k">
              Generate an invite code that{' '}
              <MemberName value={member.display_name} /> can use to claim their
              profile. The code will be valid for 72 hours.
            </p>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-(--danger) p-3 text-sm text-primary-wh40k"
              >
                {error}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" disabled={loading} onClick={handleClose}>
                Cancel
              </Button>
              <Button
                onClick={handleGenerate}
                loading={loading}
                loadingText="Generating..."
              >
                Generate Code
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-lg border border-(--card-border) bg-(--hover-bg) p-3">
              <p className="mb-1 text-xs font-semibold text-secondary-wh40k">
                Invite code
              </p>
              <CopyableId
                value={generatedCode}
                label="invite code"
                maxChars={32}
                className="max-w-full [&_code]:text-xl [&_code]:font-bold [&_code]:text-primary-wh40k"
              />
              {expiresAt && (
                <p className="mt-2 text-xs text-secondary-wh40k">
                  Expires{' '}
                  {hasMounted ? new Date(expiresAt).toLocaleString() : '—'}
                </p>
              )}
            </div>
            <div>
              <label className="text-sm font-semibold">
                Invite link
                <Input
                  ref={field}
                  readOnly
                  onFocus={(e) => e.target.select()}
                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/onboarding/claim?code=${generatedCode}`}
                  className="mt-1 min-h-11 w-full text-sm"
                />
              </label>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopy}
                className="mt-2 w-full"
              >
                Copy link
              </Button>
              <p role="status" className="mt-2 text-sm">
                {failedCopy
                  ? 'Select the link and copy it manually.'
                  : copied
                    ? 'Link copied.'
                    : ''}
              </p>
            </div>
            <p className="text-sm text-secondary-wh40k">
              Share the link privately with the player. They’ll need to sign in
              and provide their player API key.
            </p>
            <div className="flex justify-end">
              <Button onClick={handleClose}>Done</Button>
            </div>
          </>
        )}
      </div>
    </ModalShell>
  )
}
