import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@tacticus/app-core/types'
import { serverEnv } from '@tacticus/app-core/server-env'
import { authConfig } from './config'
import { hardenSessionCookieOptions } from './session-cookies'
import { guardAuthClientWithMfa } from './mfa-guard'
import { getSharedFetch } from '@/app/lib/network/undici-agent'

/** Use only getAll/setAll: per-cookie get/set/remove break auth. */
export async function createClient(): Promise<
  ReturnType<typeof createServerClient<Database>>
> {
  return createSessionClient(true)
}

/**
 * Session client that still sees an account waiting for its two-factor code as signed in.
 * Only the code-check route may use it: everything else must use `createClient()`.
 */
export async function createPendingMfaClient(): Promise<
  ReturnType<typeof createServerClient<Database>>
> {
  return createSessionClient(false)
}

async function createSessionClient(
  guardMfa: boolean
): Promise<ReturnType<typeof createServerClient<Database>>> {
  try {
    const cookieStore = await cookies()
    const siteUrl =
      process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || ''
    const isLocalhost =
      siteUrl.includes('localhost') || siteUrl.includes('127.0.0.1')
    const cookieDomain = isLocalhost ? undefined : '.tacticusanalytics.com'

    const sessionClient = createServerClient<Database>(
      serverEnv.SUPABASE_INTERNAL_URL,
      serverEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        global: { fetch: getSharedFetch() },
        auth: {
          storageKey: authConfig.session.storageKey
        },
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(
                  name,
                  value,
                  hardenSessionCookieOptions(
                    {
                      ...options,
                      ...(cookieDomain && { domain: cookieDomain })
                    },
                    siteUrl
                  )
                )
              )
            } catch {
              // Called from a Server Component; middleware refreshes sessions.
            }
          }
        }
      }
    )
    return guardMfa ? guardAuthClientWithMfa(sessionClient) : sessionClient
  } catch (_error) {
    return createServerClient<Database>(
      serverEnv.SUPABASE_INTERNAL_URL,
      serverEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        global: { fetch: getSharedFetch() },
        auth: {
          storageKey: authConfig.session.storageKey
        },
        cookies: {
          getAll() {
            return []
          },
          setAll() {
            // no-op
          }
        }
      }
    )
  }
}

/** Bypasses RLS: trusted server operations only. */
export function createServiceClient(
  signal?: AbortSignal
): ReturnType<typeof createServerClient<Database>> {
  const sharedFetch = getSharedFetch()
  const serviceFetch: typeof globalThis.fetch = signal
    ? (input, init) => sharedFetch(input, { ...init, signal })
    : sharedFetch
  return createServerClient<Database>(
    serverEnv.SUPABASE_INTERNAL_URL,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY,
    {
      global: { fetch: serviceFetch },
      auth: {
        autoRefreshToken: false,
        persistSession: false
      },
      cookies: {
        getAll() {
          return []
        },
        setAll() {}
      }
    }
  )
}

/**
 * RLS-scoped client for a caller-presented access token (no cookies, no
 * refresh). Postgres sees the token's own `sub` and role on every query.
 */
export function createAccessTokenClient(
  accessToken: string
): ReturnType<typeof createServerClient<Database>> {
  return createServerClient<Database>(
    serverEnv.SUPABASE_INTERNAL_URL,
    serverEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: {
        fetch: getSharedFetch(),
        headers: { Authorization: `Bearer ${accessToken}` }
      },
      auth: {
        autoRefreshToken: false,
        persistSession: false
      },
      cookies: {
        getAll() {
          return []
        },
        setAll() {}
      }
    }
  )
}

/** Signed URLs carry the internal host; rewrite before returning to clients. */
export function toPublicSignedUrl(
  signedUrl: string | null | undefined
): string | null {
  if (!signedUrl) return null

  const internalUrl = serverEnv.SUPABASE_INTERNAL_URL
  const publicUrl = serverEnv.NEXT_PUBLIC_SUPABASE_URL

  if (internalUrl === publicUrl) return signedUrl

  if (signedUrl.startsWith(internalUrl)) {
    return signedUrl.replace(internalUrl, publicUrl)
  }

  try {
    const internalHost = new URL(internalUrl).host
    const publicHost = new URL(publicUrl).host
    return signedUrl.replace(internalHost, publicHost)
  } catch {
    return signedUrl
  }
}
