'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { Button, Input, Label } from '@tacticus/ui-kit'
import { CheckCircle2, ExternalLink } from 'lucide-react'
import { dbClient } from '@/app/lib/db/client'
import { createComponentLogger } from '@/app/lib/logging/client'
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import { ValidationError } from '@/app/components/ui/ValidationError'

const logger = createComponentLogger('onboarding.leader-seat-claim')

/** For a new guild's registrar, who has no officer to issue an invite. */
export function LeaderSeatClaim({
  guildName,
  onClaimed,
  disabled = false,
  onBusyChange
}: {
  guildName: string | null
  onClaimed?: () => void
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}) {
  const router = useRouter()
  const field = useRef<HTMLInputElement>(null)
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  // The seat is bound either way.
  const [onboardingFinalized, setOnboardingFinalized] = useState(true)

  useEffect(() => {
    if (error && !busy) field.current?.focus()
  }, [error, busy])

  async function claim() {
    if (busy || disabled) return
    if (!apiKey.trim()) {
      setError('Enter your Player API key')
      return
    }
    setBusy(true)
    onBusyChange?.(true)
    setError(null)

    try {
      const mintResponse = await fetch('/api/onboarding/leader/claim-seat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() })
      })
      const minted = await mintResponse.json()
      if (!mintResponse.ok) {
        setError(
          extractErrorMessage(minted) ||
            'Could not verify that key against your roster.'
        )
        return
      }

      const supabase = dbClient()
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) {
        setError('Your session expired. Sign in again.')
        return
      }

      // Invites are bearer credentials, but this code is bound to the account that proved possession.
      const { data, error: claimError } = await supabase.rpc(
        'claim_bootstrap_seat',
        { p_code: minted.code }
      )
      if (claimError) {
        logger.error({ err: claimError }, 'Leader seat bind failed')
        setError('Could not link your profile. Please try again.')
        return
      }
      const result = data as { success: boolean; error?: string }
      if (!result?.success) {
        setError(result?.error || 'Could not link your profile.')
        return
      }

      // Best-effort: the seat is bound, so failures must not read as a failed claim.
      let profileCompleted = true
      try {
        const completeResponse = await fetch(
          '/api/onboarding/complete-via-invite',
          { method: 'POST' }
        )
        if (!completeResponse.ok) {
          profileCompleted = false
          logger.warn(
            { status: completeResponse.status },
            'complete-via-invite rejected after seat claim'
          )
        }
      } catch (err) {
        profileCompleted = false
        logger.warn({ err }, 'complete-via-invite failed after seat claim')
      }
      setOnboardingFinalized(profileCompleted)
      try {
        await fetch('/api/player-api-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apiKey: apiKey.trim() })
        })
      } catch (err) {
        logger.warn({ err }, 'API key save failed after seat claim')
      }

      onClaimed?.()
      setDone(true)
      setApiKey('')
      router.refresh()
    } catch (err) {
      logger.error({ err }, 'Leader seat claim threw')
      setError('An error occurred while claiming your profile.')
    } finally {
      setBusy(false)
      onBusyChange?.(false)
    }
  }

  if (done) {
    return (
      <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 text-sm">
        <div role="status" className="flex items-start gap-2">
          <CheckCircle2
            className="mt-0.5 size-4 shrink-0 text-(--accent)"
            aria-hidden="true"
          />
          {onboardingFinalized ? (
            <p key="finalized">
              Your profile is linked. You can open your dashboard.
            </p>
          ) : (
            <p key="manual">
              Your profile is linked. We could not mark setup complete. Open
              your dashboard to continue.
            </p>
          )}
        </div>
        <Link
          href="/home"
          className="inline-flex min-h-11 items-center rounded-md font-semibold text-(--accent) underline underline-offset-4"
        >
          Go to your dashboard
        </Link>
      </div>
    )
  }
  return (
    <form
      method="post"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        void claim()
      }}
    >
      <p
        id="player-key-hint"
        className="text-sm leading-relaxed wrap-anywhere text-secondary-wh40k"
      >
        Use a key with <strong>Player</strong> read access to match your profile
        to the roster for {guildName || 'this guild'}. No invite code is needed
        for the first registrar.
      </p>
      <a
        href="https://api.tacticusgame.com/"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-(--accent) hover:underline"
      >
        api.tacticusgame.com
        <ExternalLink className="size-4" aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <Label htmlFor="leader-seat-key" className="block">
        Player API key
      </Label>
      <Input
        id="leader-seat-key"
        ref={field}
        type="password"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="none"
        value={apiKey}
        onChange={(event) => {
          setApiKey(event.target.value)
          if (error) setError(null)
        }}
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error ? 'player-key-hint leader-seat-error' : 'player-key-hint'
        }
        className="min-h-11 text-base sm:text-sm"
      />
      {error && <ValidationError id="leader-seat-error" message={error} />}
      <Button
        type="submit"
        disabled={busy || disabled}
        className="min-h-11 w-full text-sm"
      >
        {busy ? 'Verifying…' : 'Link my profile'}
      </Button>
    </form>
  )
}
