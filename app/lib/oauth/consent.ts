import type { User } from '@supabase/supabase-js'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { findActiveBanForAuthUser } from '@/app/lib/auth/user-bans'

/** Authorization ids are opaque tokens from the auth server; refuse anything else. */
export function parseAuthorizationId(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
    ? value
    : null
}

export function consentPath(authorizationId: string): string {
  return `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`
}

export function loginPathFor(path: string): string {
  return `/auth/login?redirectTo=${encodeURIComponent(path)}`
}

export type ConsentUser =
  { state: 'signed-out' } | { state: 'banned' } | { state: 'ok'; user: User }

/** Signed-in, unbanned user for the consent and connected-apps pages. Fails closed. */
export async function resolveConsentUser(
  supabase: TypedSupabaseClient
): Promise<ConsentUser> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return { state: 'signed-out' }
  if (await findActiveBanForAuthUser(data.user)) return { state: 'banned' }
  return { state: 'ok', user: data.user }
}

/** Host shown to the user so they can tell where the app sends them. */
export function displayHost(uri: string): string {
  try {
    const url = new URL(uri)
    return url.host || url.protocol.replace(/:$/, '')
  } catch {
    return 'an unknown address'
  }
}

/** The auth server builds these; still refuse anything that is not a URL with a scheme. */
export function safeRedirectTarget(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'javascript:' || url.protocol === 'data:'
      ? null
      : url.toString()
  } catch {
    return null
  }
}
