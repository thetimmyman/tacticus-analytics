import type { User } from '@supabase/supabase-js'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { dbForAccessToken, serviceDb } from '@/app/lib/db'
import { findActiveBanForAuthUser } from '@/app/lib/auth/user-bans'

/** Why a bearer request was refused; maps to the HTTP challenge. */
export type McpAuthFailure =
  | { kind: 'missing_token' }
  | { kind: 'invalid_token'; description: string }
  | { kind: 'banned' }

export type McpCaller = {
  user: User
  /** OAuth client the token was issued to. */
  clientId: string
  /** RLS client acting as the token holder. */
  db: TypedSupabaseClient
  accessToken: string
}

const BEARER = /^Bearer\s+([A-Za-z0-9\-_.]+)$/

export function readBearerToken(header: string | null): string | null {
  if (!header) return null
  const match = BEARER.exec(header.trim())
  return match ? match[1] : null
}

/** Payload of a JWT whose signature the auth server has already accepted. */
function decodeVerifiedPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const json = Buffer.from(part, 'base64url').toString('utf8')
    const value: unknown = JSON.parse(json)
    return value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/**
 * Accepts only access tokens the auth server issued through its OAuth flow
 * (they carry `client_id`), so ordinary browser sessions cannot be replayed
 * here and every call is attributable to a client the user approved.
 * The auth server validates the signature, expiry and session (a revoked
 * grant ends its sessions, so its tokens stop working here).
 */
export async function authenticateMcpRequest(
  authorization: string | null
): Promise<
  { ok: true; caller: McpCaller } | { ok: false; failure: McpAuthFailure }
> {
  const token = readBearerToken(authorization)
  if (!token) return { ok: false, failure: { kind: 'missing_token' } }

  const client = dbForAccessToken(token)
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) {
    return {
      ok: false,
      failure: {
        kind: 'invalid_token',
        description: 'Token is invalid or expired'
      }
    }
  }

  const payload = decodeVerifiedPayload(token)
  const clientId = payload?.client_id
  if (typeof clientId !== 'string' || clientId.length === 0) {
    return {
      ok: false,
      failure: {
        kind: 'invalid_token',
        description: 'Token was not issued to an approved app'
      }
    }
  }
  if (payload?.sub !== data.user.id) {
    return {
      ok: false,
      failure: { kind: 'invalid_token', description: 'Token subject mismatch' }
    }
  }

  // Fails closed: a ledger lookup error throws and the request is refused.
  const ban = await findActiveBanForAuthUser(data.user)
  if (ban) return { ok: false, failure: { kind: 'banned' } }

  return {
    ok: true,
    caller: { user: data.user, clientId, db: client, accessToken: token }
  }
}

/**
 * Fresh, service-role read of the caller's admin flag for every cross-guild
 * call. Any error or missing row means "not an admin".
 */
export async function isCurrentAppAdmin(userId: string): Promise<boolean> {
  try {
    const { data, error } = await serviceDb()
      .from('player_mapping')
      .select('is_app_admin')
      .eq('user_id', userId)
      .eq('is_current', true)
      .maybeSingle()
    if (error || !data) return false
    return data.is_app_admin === true
  } catch {
    return false
  }
}
