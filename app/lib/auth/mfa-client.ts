'use client'

/**
 * Browser-side two-factor calls. The auth server owns the rules: it requires a challenged
 * session before a verified factor can be removed, and issues the upgraded session. Code
 * checks go through `/api/auth/mfa/verify`, which holds the per-account attempt budget.
 * This module only sequences calls and maps results to the shapes the forms render.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  normalizeTotpCode,
  MFA_CODE_LENGTH,
  pendingMfaFactors,
  totpFactorSummaries,
  verifiedMfaFactors,
  type MfaFactorSummary
} from './mfa'

type AuthClient = Pick<SupabaseClient, 'auth'>

export const MFA_VERIFY_ENDPOINT = '/api/auth/mfa/verify'

export interface MfaFactorList {
  /** Every authenticator-app factor, finished or not. Other factor types are left out. */
  all: MfaFactorSummary[]
  verified: MfaFactorSummary[]
  pending: MfaFactorSummary[]
}

export type MfaCallResult<T> =
  | { ok: true; data: T }
  | {
      ok: false
      error: {
        message?: string | null
        code?: string | null
        status?: number
        retryAfterSeconds?: number
      }
    }

export async function listAuthenticatorFactors(
  client: AuthClient
): Promise<MfaCallResult<MfaFactorList>> {
  const { data, error } = await client.auth.mfa.listFactors()
  if (error || !data) return { ok: false, error: error ?? {} }
  const all = totpFactorSummaries(data.all)
  return {
    ok: true,
    data: {
      all,
      verified: verifiedMfaFactors(all),
      pending: pendingMfaFactors(all)
    }
  }
}

/**
 * Checks a code through the app's verify route. Success upgrades the session to aal2; the
 * route rewrites the session cookies, which the browser client reads on its next call.
 */
export async function verifyAuthenticatorCode(
  factorId: string,
  rawCode: string
): Promise<MfaCallResult<null>> {
  const code = normalizeTotpCode(rawCode)
  if (code.length !== MFA_CODE_LENGTH) {
    return { ok: false, error: { code: 'mfa_verification_failed' } }
  }
  const response = await fetch(MFA_VERIFY_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ factorId, code })
  })
  if (response.ok) return { ok: true, data: null }
  const payload = (await response.json().catch(() => null)) as {
    error?: {
      message?: string | null
      code?: string | null
      retryAfterSeconds?: number
    }
  } | null
  return {
    ok: false,
    error: { ...(payload?.error ?? {}), status: response.status }
  }
}
