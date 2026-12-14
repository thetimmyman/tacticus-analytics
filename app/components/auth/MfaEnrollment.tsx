'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Panel } from '@tacticus/ui-kit'
import { ShieldCheck, ShieldOff, ShieldQuestionMark } from 'lucide-react'
import { dbClient } from '@/app/lib/db/client'
import { FormField } from '@/app/components/ui/FormField'
import { ValidationError } from '@/app/components/ui/ValidationError'
import {
  MFA_CODE_LENGTH,
  normalizeTotpCode,
  userFacingMfaError,
  type MfaFactorSummary
} from '@/app/lib/auth/mfa'
import {
  listAuthenticatorFactors,
  verifyAuthenticatorCode
} from '@/app/lib/auth/mfa-client'

interface PendingEnrollment {
  factorId: string
  /** SVG data URI from the auth server; shown for this setup only and never stored. */
  qrCode: string
  /** Setup key for apps that cannot scan; shown for this setup only and never logged. */
  secret: string
}

type Mode = 'idle' | 'enrolling' | 'removing'

const FACTOR_NAME = 'Authenticator app'

/**
 * Account security card: turn on, list and turn off authenticator-app sign-in. The auth
 * server decides every outcome (it rejects a removal from a session that has not passed a
 * challenge); this card adds a fresh code check before removal and never weakens that rule.
 */
export default function MfaEnrollment() {
  const [factors, setFactors] = useState<MfaFactorSummary[]>([])
  /** False when the factor list could not be read: the state is unknown, not "off". */
  const [factorsKnown, setFactorsKnown] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<Mode>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [enrollment, setEnrollment] = useState<PendingEnrollment | null>(null)
  const [code, setCode] = useState('')
  const codeRef = useRef<HTMLInputElement>(null)

  const verified = factors.filter((factor) => factor.status === 'verified')
  const pending = factors.filter((factor) => factor.status === 'unverified')
  const enabled = verified.length > 0

  const loadFactors = useCallback(async () => {
    try {
      const result = await listAuthenticatorFactors(dbClient())
      if (!result.ok) {
        setError(userFacingMfaError(result.error))
        setFactorsKnown(false)
        return
      }
      setFactors(result.data.all)
      setFactorsKnown(true)
    } catch {
      setError(userFacingMfaError(null))
      setFactorsKnown(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      await loadFactors()
      if (active) setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [loadFactors])

  useEffect(() => {
    if (mode !== 'idle') codeRef.current?.focus()
  }, [mode, enrollment])

  const reset = useCallback(() => {
    setMode('idle')
    setEnrollment(null)
    setCode('')
    setError(null)
  }, [])

  /**
   * An abandoned setup leaves an unverified authenticator-app factor, and the auth server
   * refuses a second factor with the same name while it exists; clear only those, so a
   * new setup starts clean. Verified factors and other factor types are never touched.
   */
  const clearPending = useCallback(
    async (pendingFactors: MfaFactorSummary[]): Promise<boolean> => {
      for (const factor of pendingFactors) {
        const { error: unenrollError } = await dbClient().auth.mfa.unenroll({
          factorId: factor.id
        })
        if (unenrollError) {
          setError(userFacingMfaError(unenrollError))
          return false
        }
      }
      return true
    },
    []
  )

  async function retryLoad() {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await loadFactors()
    } finally {
      setBusy(false)
    }
  }

  async function beginEnrollment() {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      // Read the list again rather than trusting the rendered one, which may be stale or
      // missing after a failed load.
      const current = await listAuthenticatorFactors(dbClient())
      if (!current.ok) {
        setError(userFacingMfaError(current.error))
        return
      }
      if (current.data.verified.length > 0) return
      if (!(await clearPending(current.data.pending))) return
      const { data, error: enrollError } = await dbClient().auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: FACTOR_NAME
      })
      if (enrollError || !data?.totp) {
        setError(userFacingMfaError(enrollError))
        return
      }
      setEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret
      })
      setCode('')
      setMode('enrolling')
    } catch {
      setError(userFacingMfaError(null))
    } finally {
      setBusy(false)
      await loadFactors()
    }
  }

  async function cancelEnrollment() {
    if (busy) return
    const factorId = enrollment?.factorId
    setBusy(true)
    try {
      if (factorId) {
        const { error: unenrollError } = await dbClient().auth.mfa.unenroll({
          factorId
        })
        if (unenrollError) setError(userFacingMfaError(unenrollError))
      }
    } catch {
      setError(userFacingMfaError(null))
    } finally {
      setBusy(false)
      setMode('idle')
      setEnrollment(null)
      setCode('')
      await loadFactors()
    }
  }

  async function confirmEnrollment(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !enrollment) return
    if (code.length !== MFA_CODE_LENGTH) {
      setError(`Enter the ${MFA_CODE_LENGTH}-digit code from your app.`)
      codeRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await verifyAuthenticatorCode(enrollment.factorId, code)
      if (!result.ok) {
        setError(userFacingMfaError(result.error))
        setCode('')
        codeRef.current?.focus()
        return
      }
      // This session is now at the higher level. Other sessions opened with the password
      // alone must not outlive turning two-factor on, so end them (best effort; the server
      // rule refuses their signed-in pages either way). Only claim it when it worked.
      let othersSignedOut = false
      try {
        const { error: signOutError } = await dbClient().auth.signOut({
          scope: 'others'
        })
        othersSignedOut = !signOutError
      } catch {
        othersSignedOut = false
      }
      setEnrollment(null)
      setCode('')
      setMode('idle')
      setNotice(
        othersSignedOut
          ? 'Two-factor authentication is on. Other devices were signed out and will ask for a code when you sign in again.'
          : "Two-factor authentication is on. We couldn't sign out your other devices just now; they will ask for a code before they can continue."
      )
      await loadFactors()
    } catch {
      setError(userFacingMfaError(null))
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemoval(event: React.FormEvent) {
    event.preventDefault()
    const factor = verified[0]
    if (busy || !factor) return
    if (code.length !== MFA_CODE_LENGTH) {
      setError(`Enter the ${MFA_CODE_LENGTH}-digit code from your app.`)
      codeRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      // A fresh code first, so an unattended signed-in browser cannot switch protection off.
      const check = await verifyAuthenticatorCode(factor.id, code)
      if (!check.ok) {
        setError(userFacingMfaError(check.error))
        setCode('')
        codeRef.current?.focus()
        return
      }
      const { error: unenrollError } = await dbClient().auth.mfa.unenroll({
        factorId: factor.id
      })
      if (unenrollError) {
        setError(userFacingMfaError(unenrollError))
        return
      }
      setCode('')
      setMode('idle')
      setNotice('Two-factor authentication is off for this account.')
      await loadFactors()
    } catch {
      setError(userFacingMfaError(null))
    } finally {
      setBusy(false)
    }
  }

  const codeField = (
    <FormField
      ref={codeRef}
      id="mfa-profile-code"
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
      disabled={busy}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
        setCode(normalizeTotpCode(e.target.value))
      }
      placeholder="123456"
      className="tracking-[0.35em] font-mono max-w-xs"
    />
  )

  return (
    <Panel
      id="two-factor"
      tabIndex={-1}
      title="Two-factor authentication"
      headingLevel={2}
      className="scroll-mt-24"
      data-testid="mfa-enrollment"
      actions={
        !loading && (
          <span
            data-testid="mfa-status"
            className="inline-flex items-center gap-1.5 rounded-md border border-(--card-border) px-2.5 py-1 text-xs font-medium text-primary-wh40k"
          >
            {!factorsKnown ? (
              <ShieldQuestionMark className="h-4 w-4" aria-hidden="true" />
            ) : enabled ? (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShieldOff className="h-4 w-4" aria-hidden="true" />
            )}
            {!factorsKnown ? 'Unknown' : enabled ? 'On' : 'Off'}
          </span>
        )
      }
    >
      <p className="text-sm text-secondary-wh40k">
        Add a one-time code from an authenticator app to password and social
        sign-in. It is optional.
      </p>
      <Link
        href="/faq#two-factor"
        className="mb-1 inline-flex min-h-11 items-center py-1 text-sm font-medium text-primary-wh40k underline underline-offset-2"
      >
        Setup and lost phone help
      </Link>

      {error && <ValidationError message={error} className="mb-4" />}
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-md border border-(--card-border) bg-(--success-bg) p-3 text-sm text-primary-wh40k"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <p role="status" className="text-sm text-secondary-wh40k">
          Checking your security settings…
        </p>
      ) : mode === 'enrolling' && enrollment ? (
        <form method="post" onSubmit={confirmEnrollment} noValidate>
          <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
            <div className="rounded-lg bg-white p-2 w-fit mx-auto sm:mx-0">
              {/* Data URI from the auth server; next/image adds nothing for an inline SVG. */}
              <img
                src={enrollment.qrCode}
                alt="QR code for your authenticator app"
                width={176}
                height={176}
                className="h-44 w-44"
              />
            </div>
            <div className="space-y-4 min-w-0">
              <ol className="list-decimal pl-5 text-sm text-secondary-wh40k space-y-1">
                <li>Scan the code with an authenticator app.</li>
                <li>
                  Or enter this setup key by hand:
                  <code
                    data-testid="mfa-secret"
                    className="mt-1 block break-all rounded-sm bg-(--input-bg) px-2 py-1.5 font-mono text-xs text-primary-wh40k select-all"
                  >
                    {enrollment.secret}
                  </code>
                </li>
                <li>Enter the {MFA_CODE_LENGTH}-digit code the app shows.</li>
              </ol>
              {codeField}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  className="btn-wh40k min-h-11 text-sm"
                  onClick={() => void cancelEnrollment()}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-11 rounded-md bg-accent-wh40k px-4 py-2 text-sm font-medium text-on-accent-wh40k hover:inset-ring-2 disabled:opacity-60"
                  disabled={busy}
                >
                  {busy ? 'Verifying…' : 'Turn on two-factor'}
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : !factorsKnown ? (
        <div className="space-y-3">
          <p className="text-sm text-secondary-wh40k">
            We couldn&apos;t check whether two-factor is on for this account.
          </p>
          <button
            type="button"
            className="btn-wh40k min-h-11 text-sm"
            onClick={() => void retryLoad()}
            disabled={busy}
          >
            {busy ? 'Checking…' : 'Check again'}
          </button>
        </div>
      ) : mode === 'removing' && enabled ? (
        <form
          method="post"
          onSubmit={confirmRemoval}
          noValidate
          className="space-y-4"
        >
          <p className="text-sm text-secondary-wh40k">
            Enter a current code to turn two-factor off. Your account will go
            back to password or social sign-in only.
          </p>
          {codeField}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              className="btn-wh40k min-h-11 text-sm"
              onClick={reset}
              disabled={busy}
            >
              Keep it on
            </button>
            <button
              type="submit"
              className="btn-wh40k min-h-11 text-sm"
              disabled={busy}
            >
              {busy ? 'Turning off…' : 'Turn off two-factor'}
            </button>
          </div>
        </form>
      ) : enabled ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-primary-wh40k">
            Authenticator app is set up
            {verified[0]?.createdAt
              ? ` (added ${new Date(verified[0].createdAt).toLocaleDateString()})`
              : ''}
            .
          </p>
          <button
            type="button"
            className="btn-wh40k min-h-11 text-sm"
            onClick={() => {
              setError(null)
              setNotice(null)
              setCode('')
              setMode('removing')
            }}
          >
            Remove authenticator
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {pending.length > 0 && (
            <p className="text-sm text-secondary-wh40k">
              You started setting up two-factor but did not finish. Starting
              again replaces the unfinished setup.
            </p>
          )}
          <button
            type="button"
            className="min-h-11 rounded-md bg-accent-wh40k px-4 py-2 text-sm font-medium text-on-accent-wh40k hover:inset-ring-2 disabled:opacity-60"
            onClick={() => void beginEnrollment()}
            disabled={busy}
          >
            {busy
              ? 'Preparing…'
              : pending.length > 0
                ? 'Start again'
                : 'Set up two-factor'}
          </button>
        </div>
      )}
    </Panel>
  )
}
