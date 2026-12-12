'use client'

import { AccountFrame } from '@/app/components/auth/AccountFrame'
import { FormField } from '@/app/components/ui/FormField'
import { Button } from '@tacticus/ui-kit'

import { useState, useEffect } from 'react'
import { dbClient } from '@/app/lib/db/client'
import { useRouter, useSearchParams } from 'next/navigation'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('auth.reset-password.page')
import {
  createError,
  formatErrorForUser
} from '@tacticus/app-core/error-handler'
import {
  isTransientAuthError,
  isTransientSupabaseResult,
  withTransientAuthRetry,
  TRANSIENT_AUTH_USER_MESSAGE
} from '@/app/lib/auth/retry-transient'
import { ValidationError } from '@/app/components/ui/ValidationError'
import {
  buildChallengePath,
  MFA_INSUFFICIENT_AAL_CODE
} from '@/app/lib/auth/mfa'
import { UI_CONFIG } from '@/app/lib/config/constants'
import {
  validatePassword,
  PASSWORD_MIN_LENGTH
} from '@/app/lib/validation/auth'

export default function ResetPasswordPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const authCode = searchParams.get('code')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Remounts the alert on each submit so a repeated identical failure is announced again.
  const [submitCount, setSubmitCount] = useState(0)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    const checkSession = async () => {
      const supabase = dbClient()
      let exchangeError: Error | null = null

      const {
        data: { session: existingSession }
      } = await supabase.auth.getSession()
      let session = existingSession

      if (!session && authCode) {
        const { error } = await supabase.auth.exchangeCodeForSession(authCode)
        exchangeError = error ?? null

        if (exchangeError) {
          logger.warn(
            { exchangeError: exchangeError },
            'Password reset session exchange failed:'
          )
        }

        const {
          data: { session: exchangedSession }
        } = await supabase.auth.getSession()
        session = exchangedSession
      }

      if (!session) {
        const enhancedError = createError(
          'INVALID_RESET_LINK',
          'Invalid or expired reset link. Please request a new password reset.',
          { component: 'ResetPasswordPage', action: 'check_session' },
          exchangeError ?? undefined
        )
        const userError = formatErrorForUser(enhancedError)
        setError(userError.displayMessage)
      } else {
        setError(null)
      }
    }

    checkSession()
  }, [authCode])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitCount((count) => count + 1)

    if (password !== confirmPassword) {
      const enhancedError = createError(
        'PASSWORD_MISMATCH',
        'Passwords do not match',
        { component: 'ResetPasswordPage', action: 'validate_passwords' }
      )
      const userError = formatErrorForUser(enhancedError)
      setError(userError.displayMessage)
      return
    }

    const passwordValidation = validatePassword(password)
    if (!passwordValidation.isValid) {
      const enhancedError = createError(
        'PASSWORD_TOO_SHORT',
        passwordValidation.error ?? 'Password does not meet the policy',
        { component: 'ResetPasswordPage', action: 'validate_password_length' }
      )
      const userError = formatErrorForUser(enhancedError)
      setError(userError.displayMessage)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const supabase = dbClient()

      let {
        data: { session }
      } = await supabase.auth.getSession()
      if (!session && authCode) {
        const { error: exchangeError } =
          await supabase.auth.exchangeCodeForSession(authCode)
        if (exchangeError) {
          logger.warn(
            { exchangeError: exchangeError },
            'Password reset session exchange failed during submit:'
          )
        }

        const {
          data: { session: exchangedSession }
        } = await supabase.auth.getSession()
        session = exchangedSession
      }

      if (!session) {
        const enhancedError = createError(
          'INVALID_RESET_LINK',
          'Invalid or expired reset link. Please request a new password reset.',
          { component: 'ResetPasswordPage', action: 'validate_session' }
        )
        const userError = formatErrorForUser(enhancedError)
        setError(userError.displayMessage)
        return
      }

      const { error: updateError } = await withTransientAuthRetry(
        () => supabase.auth.updateUser({ password: password }),
        { isRetryableResult: isTransientSupabaseResult }
      )

      if (updateError) {
        // An account with an authenticator must pass the code step before a password change;
        // the reset session is kept and the challenge returns here.
        if (
          (updateError as { code?: string }).code === MFA_INSUFFICIENT_AAL_CODE
        ) {
          window.location.assign(buildChallengePath('/auth/reset-password'))
          return
        }
        throw updateError
      }

      setSuccess(true)

      setTimeout(() => {
        router.push('/auth/login')
      }, UI_CONFIG.NOTIFICATION_TIMEOUT)
    } catch (err) {
      logger.error({ err: err }, 'Password reset error:')
      const enhancedError = isTransientAuthError(err)
        ? createError(
            'NETWORK_INTERRUPTED',
            TRANSIENT_AUTH_USER_MESSAGE,
            { component: 'ResetPasswordPage', action: 'reset_password' },
            err instanceof Error ? err : undefined
          )
        : createError(
            'PASSWORD_RESET_FAILED',
            err instanceof Error ? err.message : 'Failed to reset password',
            { component: 'ResetPasswordPage', action: 'reset_password' },
            err instanceof Error ? err : undefined
          )
      const userError = formatErrorForUser(enhancedError)
      setError(userError.displayMessage)
    } finally {
      setIsLoading(false)
    }
  }

  if (success) {
    return (
      <AccountFrame>
        <div role="status" aria-live="polite" className="text-center">
          <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-green-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-primary-wh40k mb-2">
            Password Reset Successful!
          </h1>
          <p className="text-secondary-wh40k mb-4">
            Your password has been successfully reset.
          </p>
          <p className="text-secondary-wh40k text-sm">
            Redirecting to login page...
          </p>
        </div>
      </AccountFrame>
    )
  }

  return (
    <AccountFrame>
      <h1 className="text-2xl font-bold text-primary-wh40k mb-6 text-center">
        Reset Your Password
      </h1>

      {error && (
        <ValidationError key={submitCount} message={error} className="mb-6" />
      )}

      <form method="post" onSubmit={handleSubmit} className="space-y-4">
        <FormField
          id="password"
          label="New Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your new password"
          showPasswordToggle
          required
          minLength={PASSWORD_MIN_LENGTH}
        />
        <FormField
          id="confirmPassword"
          label="Confirm New Password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirm your new password"
          showPasswordToggle
          passwordToggleTarget="password confirmation"
          required
          minLength={PASSWORD_MIN_LENGTH}
        />
        <Button
          type="submit"
          size="lg"
          disabled={isLoading || !password || !confirmPassword}
          loading={isLoading}
          loadingText="Resetting..."
          className="w-full"
        >
          Reset Password
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-secondary-wh40k">
        Remember your password?{' '}
        <a
          href="/auth/login"
          className="inline-flex items-center min-h-11 font-semibold text-primary-wh40k underline underline-offset-4"
        >
          Sign in
        </a>
      </p>
    </AccountFrame>
  )
}
