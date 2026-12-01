/**
 * Server-side two-factor gate. Every server path that decides who is signed in calls
 * `auth.getUser()` on the client from `createClient()`; wrapping that one method treats a
 * verified-factor account on an aal1 session as signed out. It guards TA's own server code
 * only: row-level policies do not check the assurance level, so an aal1 access token can
 * still call the database API directly until it expires. It costs no extra auth-server call:
 * the factors come from the `getUser()` response the caller already needed.
 */

import {
  AuthApiError,
  type SupabaseClient,
  type User
} from '@supabase/supabase-js'
import {
  hasVerifiedFactor,
  isMfaChallengeRequired,
  MFA_INSUFFICIENT_AAL_CODE
} from './mfa'

type AuthClientLike = Pick<SupabaseClient, 'auth'>

export function mfaRequiredError(): AuthApiError {
  return new AuthApiError(
    'Two-factor verification required',
    401,
    MFA_INSUFFICIENT_AAL_CODE
  )
}

export function guardAuthClientWithMfa<T extends AuthClientLike>(client: T): T {
  const auth = client.auth
  const originalGetUser = auth.getUser.bind(auth)

  const guardedGetUser = (async (jwt?: string) => {
    const result = await originalGetUser(jwt)
    const user: User | null = result.data?.user ?? null
    if (result.error || !user) return result

    // Only a verified-factor account needs the token's assurance level.
    if (!hasVerifiedFactor(user)) return result
    const accessToken =
      jwt ?? (await auth.getSession()).data.session?.access_token ?? null
    if (isMfaChallengeRequired(user, accessToken)) {
      return { data: { user: null }, error: mfaRequiredError() }
    }
    return result
  }) as typeof auth.getUser

  auth.getUser = guardedGetUser
  return client
}
