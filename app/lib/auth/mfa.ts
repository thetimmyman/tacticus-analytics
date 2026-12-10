/**
 * Two-factor (TOTP) policy shared by the server auth boundary and the UI.
 *
 * A session is "assurance level 1" (aal1) after a password or OAuth sign-in and
 * "aal2" once a one-time code from a verified factor has been accepted. An
 * account that has a verified factor must hold an aal2 session before TA treats
 * the session as signed in. Everything here is pure so the same rule runs in the
 * proxy, the server client and the browser.
 */

import type { User } from '@supabase/supabase-js'

export const MFA_CHALLENGE_PATH = '/auth/mfa'
export const MFA_INSUFFICIENT_AAL_CODE = 'insufficient_aal'
export const MFA_CODE_LENGTH = 6

/**
 * How long the proxy may reuse an aal1 decision. An account can switch two-factor on
 * in another session, so an aal1 token is re-checked this often; an aal2 token can only
 * get less restricted, so it keeps the full role-cache lifetime.
 */
export const MFA_AAL1_RECHECK_MS = 60 * 1000

export type AuthenticatorAssuranceLevel = 'aal1' | 'aal2'

export interface MfaFactorSummary {
  id: string
  friendlyName: string | null
  status: 'verified' | 'unverified'
  createdAt: string | null
}

interface RawFactor {
  id: string
  factor_type?: string | null
  friendly_name?: string | null
  status: string
  created_at?: string | null
}

/** Reads the `aal` claim. Only trust it for a token the auth server just accepted. */
export function readAssuranceLevel(
  accessToken: string | null | undefined
): AuthenticatorAssuranceLevel | null {
  if (!accessToken) return null
  const payload = accessToken.split('.')[1]
  if (!payload) return null
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const claims = JSON.parse(atob(padded)) as { aal?: unknown }
    return claims.aal === 'aal2' ? 'aal2' : 'aal1'
  } catch {
    return null
  }
}

export function hasVerifiedFactor(
  user: Pick<User, 'factors'> | null | undefined
): boolean {
  return Boolean(
    user?.factors?.some(
      (factor) => factor.factor_type === 'totp' && factor.status === 'verified'
    )
  )
}

/**
 * True when the account has a verified factor but the session has not passed a
 * challenge. Unknown assurance (an unreadable token) counts as not passed, so a
 * malformed token fails closed for accounts that opted in.
 */
export function isMfaChallengeRequired(
  user: Pick<User, 'factors'> | null | undefined,
  accessToken: string | null | undefined
): boolean {
  if (!hasVerifiedFactor(user)) return false
  return readAssuranceLevel(accessToken) !== 'aal2'
}

/** Same-origin challenge URL that returns to `next` afterwards. */
export function buildChallengePath(next?: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) {
    return MFA_CHALLENGE_PATH
  }
  const params = new URLSearchParams({ redirectTo: next })
  return `${MFA_CHALLENGE_PATH}?${params.toString()}`
}

export function toFactorSummaries(
  factors: ReadonlyArray<RawFactor> | null | undefined
): MfaFactorSummary[] {
  if (!factors) return []
  return factors.map((factor) => ({
    id: factor.id,
    friendlyName: factor.friendly_name ?? null,
    status: factor.status === 'verified' ? 'verified' : 'unverified',
    createdAt: factor.created_at ?? null
  }))
}

/**
 * Authenticator-app factors from the SDK's full factor list. The SDK's `totp` bucket holds
 * verified factors only, so an unfinished setup is visible only in `all`.
 */
export function totpFactorSummaries(
  factors: ReadonlyArray<RawFactor> | null | undefined
): MfaFactorSummary[] {
  return toFactorSummaries(
    (factors ?? []).filter((factor) => factor.factor_type === 'totp')
  )
}

export function verifiedMfaFactors(
  factors: ReadonlyArray<MfaFactorSummary>
): MfaFactorSummary[] {
  return factors.filter((factor) => factor.status === 'verified')
}

export function pendingMfaFactors(
  factors: ReadonlyArray<MfaFactorSummary>
): MfaFactorSummary[] {
  return factors.filter((factor) => factor.status === 'unverified')
}

/** Digits only, capped at the code length: authenticator apps paste "123 456". */
export function normalizeTotpCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, MFA_CODE_LENGTH)
}

export type MfaErrorKind =
  'invalid_code' | 'expired' | 'rate_limited' | 'session' | 'unavailable'

interface AuthErrorLike {
  message?: string | null
  code?: string | null
  status?: number | null
}

export function classifyMfaError(
  error: AuthErrorLike | null | undefined
): MfaErrorKind {
  const message = (error?.message ?? '').toLowerCase()
  const code = (error?.code ?? '').toLowerCase()
  if (
    error?.status === 429 ||
    code.includes('rate_limit') ||
    message.includes('rate limit') ||
    message.includes('too many')
  ) {
    return 'rate_limited'
  }
  if (code.includes('expired') || message.includes('expired')) return 'expired'
  if (
    code === 'mfa_verification_failed' ||
    code === 'mfa_verification_rejected' ||
    message.includes('invalid') ||
    message.includes('incorrect')
  ) {
    return 'invalid_code'
  }
  if (
    code === MFA_INSUFFICIENT_AAL_CODE ||
    code.includes('session') ||
    message.includes('session') ||
    error?.status === 401
  ) {
    return 'session'
  }
  return 'unavailable'
}

/** User-facing copy only: never an internal code, factor id, secret or provider message. */
export function userFacingMfaError(
  error: AuthErrorLike | null | undefined
): string {
  switch (classifyMfaError(error)) {
    case 'rate_limited':
      return 'Too many attempts. Wait a few minutes, then try again.'
    case 'expired':
      return 'That code has expired. Enter the latest code from your authenticator app.'
    case 'invalid_code':
      return "That code didn't match. Check the code in your authenticator app and try again."
    case 'session':
      return 'Your sign-in has timed out. Sign in again to continue.'
    default:
      return "We couldn't complete that security step. Please try again."
  }
}
