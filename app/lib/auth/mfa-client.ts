'use client'

/**
 * Browser-side two-factor calls. The auth server owns the rules: it requires a challenged
 * session before a verified factor can be removed, and issues the upgraded session. It does
 * not lock an account after wrong codes (a self-hosted server was observed accepting
 * unlimited attempts), so throttling wrong codes belongs to the gateway in front of it.
 * This module only sequences calls and maps results to the shapes the forms render.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  normalizeTotpCode,
  MFA_CODE_LENGTH,
  toFactorSummaries,
  verifiedMfaFactors,
  type MfaFactorSummary
} from './mfa'

type AuthClient = Pick<SupabaseClient, 'auth'>

export interface MfaFactorList {
  all: MfaFactorSummary[]
  verified: MfaFactorSummary[]
  pending: MfaFactorSummary[]
}

export type MfaCallResult<T> =
  | { ok: true; data: T }
  | {
      ok: false
      error: { message?: string | null; code?: string | null; status?: number }
    }

export async function listAuthenticatorFactors(
  client: AuthClient
): Promise<MfaCallResult<MfaFactorList>> {
  const { data, error } = await client.auth.mfa.listFactors()
  if (error || !data) return { ok: false, error: error ?? {} }
  const all = toFactorSummaries(data.totp)
  return {
    ok: true,
    data: {
      all,
      verified: verifiedMfaFactors(all),
      pending: all.filter((factor) => factor.status === 'unverified')
    }
  }
}

/** Challenge and verify in one step; success upgrades the session to aal2 and rewrites its cookies. */
export async function verifyAuthenticatorCode(
  client: AuthClient,
  factorId: string,
  rawCode: string
): Promise<MfaCallResult<null>> {
  const code = normalizeTotpCode(rawCode)
  if (code.length !== MFA_CODE_LENGTH) {
    return { ok: false, error: { code: 'mfa_verification_failed' } }
  }
  const challenge = await client.auth.mfa.challenge({ factorId })
  if (challenge.error || !challenge.data) {
    return { ok: false, error: challenge.error ?? {} }
  }
  const verify = await client.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code
  })
  if (verify.error) return { ok: false, error: verify.error }
  return { ok: true, data: null }
}
