'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Button } from '@tacticus/ui-kit'
import { dbClient } from '@/app/lib/db/client'
import { FormField } from '@/app/components/ui/FormField'
import { ValidationError } from '@/app/components/ui/ValidationError'
import { validateRedirectPath } from '@/app/lib/auth/redirect'
import { authConfig } from '@/app/lib/auth/config'
import {
  classifyMfaError,
  MFA_CODE_LENGTH,
  normalizeTotpCode,
  userFacingMfaError
} from '@/app/lib/auth/mfa'
import {
  listAuthenticatorFactors,
  verifyAuthenticatorCode
} from '@/app/lib/auth/mfa-client'

const RATE_LIMIT_PAUSE_SECONDS = 60
// Longer waits (the daily cap) keep the message but not a countdown measured in hours.
const MAX_PAUSE_SECONDS = 5 * 60

type Phase = 'checking' | 'ready' | 'unavailable'

interface MfaChallengeProps {
  /** Unvalidated `redirectTo` query value; only same-origin paths are followed. */
  redirectTo?: string | null
}

/**
 * Second step of sign-in for an account with a verified authenticator. Reached from the
 * password form, the OAuth callback or the proxy; the server keeps the session out of every
 * signed-in page until this step succeeds, so leaving the screen only means staying signed out.
 */
export default function MfaChallenge({ redirectTo }: MfaChallengeProps) {
  const destination =
    validateRedirectPath(redirectTo ?? null) ??
    authConfig.redirects.afterLogin ??
    '/'
  const [phase, setPhase] = useState<Phase>('checking')
  const [factorId, setFactorId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pauseSeconds, setPauseSeconds] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const finish = useCallback(() => {
    // Full navigation so the proxy sees the upgraded session cookies.
    window.location.assign(destination)
  }, [destination])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const supabase = dbClient()
        const { data: sessionData } = await supabase.auth.getSession()
        if (!sessionData.session) {
          window.location.replace(
            `/auth/login?redirectTo=${encodeURIComponent(destination)}`
          )
          return
        }
        const { data: levels } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (levels?.currentLevel === 'aal2') {
          finish()
          return
        }
        const factors = await listAuthenticatorFactors(supabase)
        if (!active) return
        if (!factors.ok) {
          setError(userFacingMfaError(factors.error))
          setPhase('unavailable')
          return
        }
        const first = factors.data.verified[0]
        if (!first) {
          // No verified authenticator left (removed elsewhere, or only an unfinished setup):
          // nothing to challenge. The proxy never reuses a cached "owes a code" decision, so
          // it asks the auth server again on arrival and lets this session through.
          finish()
          return
        }
        setFactorId(first.id)
        setPhase('ready')
      } catch {
        if (!active) return
        setError(userFacingMfaError(null))
        setPhase('unavailable')
      }
    })()
    return () => {
      active = false
    }
  }, [destination, finish])

  useEffect(() => {
    if (phase === 'ready') inputRef.current?.focus()
  }, [phase])

  useEffect(() => {
    if (pauseSeconds <= 0) return
    const timer = window.setTimeout(() => setPauseSeconds((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [pauseSeconds])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting || pauseSeconds > 0 || !factorId) return
    if (code.length !== MFA_CODE_LENGTH) {
      setError(`Enter the ${MFA_CODE_LENGTH}-digit code from your app.`)
      inputRef.current?.focus()
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const result = await verifyAuthenticatorCode(factorId, code)
      if (result.ok) {
        finish()
        return
      }
      setError(userFacingMfaError(result.error))
      if (classifyMfaError(result.error) === 'rate_limited') {
        const wait = result.error.retryAfterSeconds ?? RATE_LIMIT_PAUSE_SECONDS
        setPauseSeconds(Math.min(MAX_PAUSE_SECONDS, wait))
      }
      setCode('')
    } catch {
      setError(userFacingMfaError(null))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await fetch('/api/auth/signout', { method: 'POST', redirect: 'manual' })
    } finally {
      window.location.replace('/auth/login')
    }
  }

  // Return focus to the field once it is enabled again after a failed attempt.
  useEffect(() => {
    if (error && !submitting && pauseSeconds === 0) inputRef.current?.focus()
  }, [error, submitting, pauseSeconds])

  const paused = pauseSeconds > 0

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-primary-wh40k mb-2">
            Two-factor verification
          </h1>
          <p className="text-sm sm:text-base text-secondary-wh40k">
            Enter the {MFA_CODE_LENGTH}-digit code from your authenticator app
            to finish signing in.
          </p>
        </div>

        {phase === 'checking' && (
          <p role="status" className="text-center text-sm text-secondary-wh40k">
            Checking your sign-in…
          </p>
        )}

        {error && <ValidationError message={error} />}

        {phase === 'ready' && (
          <form
            method="post"
            onSubmit={handleSubmit}
            className="space-y-5"
            noValidate
          >
            <FormField
              ref={inputRef}
              id="mfa-code"
              name="code"
              type="text"
              label="Authentication code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              enterKeyHint="done"
              autoCapitalize="off"
              spellCheck={false}
              required
              value={code}
              disabled={submitting}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setCode(normalizeTotpCode(e.target.value))
              }
              placeholder="123456"
              hint="Codes refresh every 30 seconds."
              className="tracking-[0.35em] text-center text-lg font-mono"
            />

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting || paused}
              loading={submitting}
              loadingText="Verifying…"
            >
              {paused ? `Try again in ${pauseSeconds}s` : 'Verify and sign in'}
            </Button>
          </form>
        )}

        {paused && (
          <p role="status" className="text-center text-sm text-secondary-wh40k">
            Verification is paused after too many attempts.
          </p>
        )}

        <div className="text-center space-y-3 pt-4 border-t border-(--card-border)">
          <p className="text-sm text-secondary-wh40k pt-4">
            No access to your authenticator app?{' '}
            <Link
              href="/faq#two-factor"
              className="text-(--accent) hover:brightness-110 underline font-medium"
            >
              Read how to recover your account
            </Link>
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="inline-flex min-h-11 items-center px-3 text-sm text-secondary-wh40k hover:text-primary-wh40k underline disabled:opacity-50"
          >
            {signingOut ? 'Signing out…' : 'Sign out and use another account'}
          </button>
        </div>
      </div>
    </div>
  )
}
