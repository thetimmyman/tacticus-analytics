'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Mail, ShieldCheck, Smartphone } from 'lucide-react'
import { Button, PageHeader, Panel } from '@tacticus/ui-kit'
import { dbClient } from '@/app/lib/db/client'
import { FormField } from '@/app/components/ui/FormField'
import {
  validatePassword,
  PASSWORD_MIN_LENGTH
} from '@/app/lib/validation/auth'
import {
  isTransientAuthError,
  isTransientSupabaseResult,
  withTransientAuthRetry,
  TRANSIENT_AUTH_USER_MESSAGE
} from '@/app/lib/auth/retry-transient'
import {
  listAuthenticatorFactors,
  verifyAuthenticatorCode
} from '@/app/lib/auth/mfa-client'
import {
  MFA_CODE_LENGTH,
  MFA_INSUFFICIENT_AAL_CODE,
  normalizeTotpCode,
  userFacingMfaError
} from '@/app/lib/auth/mfa'
import { SITE_CONFIG } from '@/app/lib/config/constants'

type Field = 'currentPassword' | 'newPassword' | 'confirmPassword' | 'mfaCode'
type Issue = { field: Field; message: string }

// Keep the account and verifier endpoints shared with sign-in. Never
// include an entered value in the error presented by this form.
async function verifyCurrentPassword(email: string, password: string) {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password })
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.success)
    return {
      error:
        response.status === 401
          ? 'Check your current password or request a reset link.'
          : response.status === 429
            ? 'Too many attempts. Wait a few minutes and try again.'
            : 'Could not verify your current password. Try again later.'
    }
  return { mfaRequired: payload.mfaRequired === true }
}

async function requestReset(email: string) {
  const redirect = new URL(
    '/auth/callback',
    SITE_CONFIG.CLEAN_URL.replace(/\/+$/, '')
  )
  redirect.searchParams.set('type', 'recovery')
  redirect.searchParams.set('next', '/auth/reset-password')
  const client = dbClient()
  const { error } = await withTransientAuthRetry(
    () =>
      client.auth.resetPasswordForEmail(email.toLowerCase(), {
        redirectTo: redirect.toString()
      }),
    { isRetryableResult: isTransientSupabaseResult }
  )
  if (error) throw error
}

export default function ChangePasswordClient({
  userEmail
}: {
  userEmail: string
}) {
  const router = useRouter()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [factor, setFactor] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [issue, setIssue] = useState<Issue | null>(null)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [recovery, setRecovery] = useState<
    'hidden' | 'open' | 'sending' | 'sent' | 'failed'
  >('hidden')
  const locked = saving || recovery === 'sending'
  const validation = validatePassword(next)
  useEffect(() => {
    if (locked) return
    const target = success
      ? 'password-done'
      : (issue?.field ?? (factor ? 'mfaCode' : null))
    if (target) document.getElementById(target)?.focus()
  }, [issue, factor, success, locked])

  function report(field: Field, message: string) {
    setIssue({ field, message })
  }
  function clear(field: Field) {
    if (issue?.field === field) setIssue(null)
  }
  function leave() {
    router.push('/profile#access')
    if (success) router.refresh()
  }
  function back() {
    setFactor(null)
    setCode('')
    setCurrent('')
    setRepeat('')
    setIssue(null)
    requestAnimationFrame(() =>
      document.getElementById('currentPassword')?.focus()
    )
  }
  async function reset() {
    if (locked || success || factor || recovery === 'sent') return
    setRecovery('sending')
    try {
      await requestReset(userEmail)
      setRecovery('sent')
    } catch {
      setRecovery('failed')
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || success) return
    if (factor) {
      if (code.length !== MFA_CODE_LENGTH)
        return report(
          'mfaCode',
          'Enter all ' + MFA_CODE_LENGTH + ' digits from your authenticator.'
        )
    } else {
      if (!current)
        return report('currentPassword', 'Enter your current password.')
      if (!validation.isValid)
        return report(
          'newPassword',
          validation.error || 'Choose another password.'
        )
      if (current === next)
        return report(
          'newPassword',
          'Choose a password different from your current one.'
        )
      if (next !== repeat)
        return report('confirmPassword', 'The new passwords don’t match.')
    }
    setIssue(null)
    setSaving(true)
    let updating = false
    try {
      const client = dbClient()
      if (factor) {
        const verified = await verifyAuthenticatorCode(factor, code)
        setCode('')
        if (!verified.ok)
          return report('mfaCode', userFacingMfaError(verified.error))
      } else {
        const result = await withTransientAuthRetry(
          () => verifyCurrentPassword(userEmail, current),
          { retries: 1 }
        )
        if (result.error) return report('currentPassword', result.error)
        if (result.mfaRequired) {
          const factors = await listAuthenticatorFactors(client)
          const first = factors.ok ? factors.data.verified[0] : null
          if (!first)
            return report(
              'currentPassword',
              userFacingMfaError(factors.ok ? null : factors.error)
            )
          setCurrent('')
          setRepeat('')
          setFactor(first.id)
          return
        }
      }
      updating = true
      const { error } = await withTransientAuthRetry(
        () => client.auth.updateUser({ password: next }),
        { isRetryableResult: isTransientSupabaseResult }
      )
      if (error) throw error
      setSuccess(true)
      setCurrent('')
      setNext('')
      setRepeat('')
      setFactor(null)
    } catch (error) {
      setCode('')
      if (!updating) {
        if (factor)
          return report(
            'mfaCode',
            'Could not check this code. Enter the latest code and try again.'
          )
        return report(
          'currentPassword',
          'Could not verify your current password. Check your connection and try again.'
        )
      }
      // A code may already be used. Start the next attempt at the password
      // form, including when the server asks for different input.
      setFactor(null)
      const reason = (error as { code?: string } | null)?.code
      if (isTransientAuthError(error))
        return report('newPassword', TRANSIENT_AUTH_USER_MESSAGE)
      if (reason === MFA_INSUFFICIENT_AAL_CODE)
        return report('currentPassword', userFacingMfaError({ code: reason }))
      report(
        'newPassword',
        reason === 'weak_password' || reason === 'same_password'
          ? 'Choose a different password and confirm it.'
          : 'Could not save your new password. Try again later.'
      )
    } finally {
      setSaving(false)
    }
  }

  if (success)
    return (
      <div className="mx-auto max-w-lg text-primary-wh40k">
        <Panel>
          <div className="flex items-start gap-3">
            <span className="inline-grid size-11 shrink-0 place-items-center rounded-full bg-(--hover-bg) text-(--accent)">
              <ShieldCheck className="size-6" aria-hidden />
            </span>
            <div className="min-w-0 space-y-2">
              <h1
                id="password-done"
                tabIndex={-1}
                className="text-xl font-semibold"
              >
                Password changed
              </h1>
              <p role="status" className="text-sm text-secondary-wh40k">
                Use your new password the next time you sign in.
              </p>
              <Button
                type="button"
                className="min-h-11 text-sm"
                onClick={leave}
              >
                Back to account access
              </Button>
            </div>
          </div>
        </Panel>
      </div>
    )

  const passwordHint =
    next && validation.isValid
      ? 'Meets the password requirements.'
      : next.length >= PASSWORD_MIN_LENGTH
        ? validation.error
        : 'Use at least ' +
          PASSWORD_MIN_LENGTH +
          ' characters, including uppercase and lowercase letters, a number and a symbol.'
  return (
    <div className="mx-auto max-w-xl space-y-(--kit-gap) text-sm text-primary-wh40k">
      <PageHeader kicker="Account access" title="Change password" />
      <Panel>
        <form method="post" noValidate onSubmit={submit}>
          <fieldset className="min-w-0 space-y-3" disabled={locked}>
            {factor ? (
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-(--hover-bg) text-(--accent)">
                    <Smartphone aria-hidden className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold">
                      Confirm with your authenticator
                    </h2>
                    <p className="text-secondary-wh40k">
                      Current password verified. Enter the {MFA_CODE_LENGTH}
                      -digit code to finish.
                    </p>
                  </div>
                </div>
                <FormField
                  id="mfaCode"
                  label="Authentication code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  required
                  className="scroll-my-28 font-mono text-lg tracking-[0.32em]"
                  placeholder="000000"
                  value={code}
                  onChange={(e) => {
                    setCode(normalizeTotpCode(e.target.value))
                    clear('mfaCode')
                  }}
                  error={issue?.field === 'mfaCode' ? issue.message : undefined}
                />
                <Button
                  type="button"
                  className="min-h-11 px-2 text-sm"
                  variant="ghost"
                  onClick={back}
                >
                  Back to passwords
                </Button>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <FormField
                    label="Current password"
                    id="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                    showPasswordToggle
                    passwordToggleTarget="current password"
                    value={current}
                    className="scroll-my-28 text-base"
                    onChange={(e) => {
                      setCurrent(e.target.value)
                      clear('currentPassword')
                    }}
                    error={
                      issue?.field === 'currentPassword'
                        ? issue.message
                        : undefined
                    }
                  />
                  {recovery === 'sent' ? (
                    <p
                      role="status"
                      className="flex min-h-11 items-center gap-2 text-sm"
                    >
                      <Check className="size-4 shrink-0" aria-hidden />
                      Check your inbox for the password reset link.
                    </p>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 px-1! text-sm underline underline-offset-4"
                        aria-expanded={recovery !== 'hidden'}
                        aria-controls="recover-password"
                        onClick={() =>
                          setRecovery(recovery === 'hidden' ? 'open' : 'hidden')
                        }
                      >
                        Forgot your password?
                      </Button>
                      <div
                        id="recover-password"
                        hidden={recovery === 'hidden'}
                        className="space-y-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3"
                      >
                        <p>
                          We’ll send a reset link to your account email. You can
                          also use this link if you usually sign in with Discord
                          or Google.
                        </p>
                        {recovery === 'failed' && (
                          <p role="alert">
                            Couldn’t send the reset email. Check your connection
                            and try again later.
                          </p>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11 gap-2 text-sm"
                          onClick={reset}
                          loading={recovery === 'sending'}
                          loadingText="Sending…"
                        >
                          <Mail className="size-4 shrink-0" aria-hidden />
                          Email a reset link
                        </Button>
                      </div>
                    </>
                  )}
                </div>
                <FormField
                  label="New password"
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  showPasswordToggle
                  passwordToggleTarget="new password"
                  value={next}
                  className="scroll-my-28 text-base"
                  hint={passwordHint}
                  error={
                    issue?.field === 'newPassword' ? issue.message : undefined
                  }
                  onChange={(e) => {
                    setNext(e.target.value)
                    if (
                      issue?.field === 'newPassword' ||
                      issue?.field === 'confirmPassword'
                    )
                      setIssue(null)
                  }}
                />
                <FormField
                  label="Confirm new password"
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  showPasswordToggle
                  passwordToggleTarget="password confirmation"
                  value={repeat}
                  className="scroll-my-28 text-base"
                  hint={
                    repeat && repeat === next ? 'Passwords match.' : undefined
                  }
                  error={
                    issue?.field === 'confirmPassword'
                      ? issue.message
                      : undefined
                  }
                  onChange={(e) => {
                    setRepeat(e.target.value)
                    clear('confirmPassword')
                  }}
                />
              </>
            )}
          </fieldset>

          <p className="mt-4 border-t border-(--card-border) pt-3 text-sm text-secondary-wh40k">
            You may need to sign in again on other devices.
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              className="min-h-11 px-3 text-sm"
              variant="ghost"
              disabled={locked}
              onClick={leave}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="min-h-11 px-3 text-sm"
              loading={saving}
              loadingText={factor ? 'Verifying…' : 'Checking…'}
              disabled={locked}
            >
              {factor ? 'Verify and change password' : 'Change password'}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  )
}
