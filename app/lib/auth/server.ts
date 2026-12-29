import { createServerClient } from '@supabase/ssr'
import * as nextHeaders from 'next/headers'
import type { NextResponse } from 'next/server'
import type { Database } from '@tacticus/app-core/types'
import { serverEnv } from '@tacticus/app-core/server-env'
import { authConfig } from './config'
import {
  createServerSessionCookieHandler,
  hardenSessionCookieOptions,
  isSessionCookieName,
  parseCookieEntries,
  reconcileSessionCookies,
  resolveSessionCookieDomainFromUrl
} from './session-cookies'
import { guardAuthClientWithMfa } from './mfa-guard'
import { getSharedFetch } from '@/app/lib/network/undici-agent'

function firstForwardedHost(value: string | null): string | undefined {
  const first = value?.split(',')[0]?.trim()
  return first || undefined
}

async function readRequestHeadersSafely(): Promise<{
  rawCookieHeader: string | null
  requestHost: string | undefined
}> {
  try {
    const headersFn = (nextHeaders as { headers?: typeof nextHeaders.headers })
      .headers
    if (typeof headersFn === 'function') {
      const hdrs = await headersFn()
      return {
        rawCookieHeader: hdrs.get('cookie'),
        requestHost:
          firstForwardedHost(hdrs.get('x-forwarded-host')) ??
          hdrs.get('host') ??
          undefined
      }
    }
  } catch {
    // Outside a request header context (or mocked without headers()).
  }
  return { rawCookieHeader: null, requestHost: undefined }
}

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

export interface RouteAuthClientResult {
  client: ReturnType<typeof createServerClient<Database>>
  /**
   * Appends all collected Set-Cookie and no-store headers directly onto the
   * returned response without touching Next.js's name-keyed mutable cookie
   * store, so host-only clears and parent-domain session cookies both survive
   * route finalization intact.
   */
  applyCookies<T extends NextResponse>(response: T): T
}

/**
 * Auth client for Route Handlers that establish, upgrade, or clear a session.
 * Buffers Set-Cookie headers in memory instead of calling `cookies().set()`,
 * avoiding Next.js's `appendMutableCookies` single-name Map collapse when both
 * a host-only clear and a parent-domain cookie share the same cookie name.
 */
export async function createRouteAuthClient(
  request?: Request,
  options: { guardMfa?: boolean } = {}
): Promise<RouteAuthClientResult> {
  const guardMfa = options.guardMfa ?? true
  const fallbackHeaders = request ? null : await readRequestHeadersSafely()
  const rawCookieHeader =
    request?.headers.get('cookie') ?? fallbackHeaders?.rawCookieHeader ?? null

  let requestOriginOrHost =
    process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || ''
  if (!requestOriginOrHost && request) {
    requestOriginOrHost =
      firstForwardedHost(request.headers.get('x-forwarded-host')) ??
      request.headers.get('host') ??
      new URL(request.url).origin
  } else if (!requestOriginOrHost && fallbackHeaders?.requestHost) {
    requestOriginOrHost = fallbackHeaders.requestHost
  }

  const cookieDomain = resolveSessionCookieDomainFromUrl(requestOriginOrHost)
  const storageKey = authConfig.session.storageKey

  let rawEntries = rawCookieHeader ? parseCookieEntries(rawCookieHeader) : []
  if (rawEntries.length === 0 && !rawCookieHeader) {
    try {
      const cookieStore = await nextHeaders.cookies()
      rawEntries = cookieStore.getAll()
    } catch {
      // Outside a request cookie context.
    }
  }

  const initialReconciled = reconcileSessionCookies(rawEntries, storageKey)
  const cookieHandler = createServerSessionCookieHandler({
    storageKey,
    initialReconciled,
    cookieDomain,
    hostOrOrigin: requestOriginOrHost
  })

  const sessionClient = createServerClient<Database>(
    serverEnv.SUPABASE_INTERNAL_URL,
    serverEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: { fetch: getSharedFetch() },
      auth: {
        storageKey
      },
      ...(cookieDomain ? { cookieOptions: { domain: cookieDomain } } : {}),
      cookies: {
        getAll() {
          return cookieHandler.getAll()
        },
        setAll(cookiesToSet, responseHeaders) {
          cookieHandler.applySetAll(cookiesToSet, responseHeaders)
        }
      }
    }
  )

  return {
    client: guardMfa ? guardAuthClientWithMfa(sessionClient) : sessionClient,
    applyCookies<T extends NextResponse>(response: T): T {
      const setCookies = cookieHandler.getPendingSetCookies()
      if (setCookies.length > 0) {
        const existing = new Set(response.headers.getSetCookie())
        for (const serialized of setCookies) {
          if (!existing.has(serialized)) {
            response.headers.append('Set-Cookie', serialized)
            existing.add(serialized)
          }
        }
        for (const [key, value] of Object.entries(
          cookieHandler.getPendingResponseHeaders()
        )) {
          response.headers.set(key, value)
        }
      }
      return response
    }
  }
}

async function createSessionClient(
  guardMfa: boolean
): Promise<ReturnType<typeof createServerClient<Database>>> {
  try {
    const cookieStore = await nextHeaders.cookies()
    const { rawCookieHeader, requestHost } = await readRequestHeadersSafely()

    const siteUrl =
      process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || ''
    const cookieDomain = resolveSessionCookieDomainFromUrl(
      siteUrl || requestHost
    )
    const storageKey = authConfig.session.storageKey

    // Seed an in-memory map from reconciled cookies so partial setAll writes
    // (such as a PKCE verifier or a single changed chunk) never revert getAll()
    // back to Next.js's unreconciled last-wins cookieStore.
    let liveCookieMap: Map<string, string> | null = null
    const ensureLiveMap = (): Map<string, string> => {
      if (liveCookieMap) return liveCookieMap
      const rawEntries = rawCookieHeader
        ? parseCookieEntries(rawCookieHeader)
        : cookieStore.getAll()
      const reconciled = reconcileSessionCookies(rawEntries, storageKey)
      liveCookieMap = new Map(
        reconciled.entries.map((entry) => [entry.name, entry.value])
      )
      return liveCookieMap
    }

    const sessionClient = createServerClient<Database>(
      serverEnv.SUPABASE_INTERNAL_URL,
      serverEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        global: { fetch: getSharedFetch() },
        auth: {
          storageKey
        },
        ...(cookieDomain ? { cookieOptions: { domain: cookieDomain } } : {}),
        cookies: {
          getAll() {
            return Array.from(ensureLiveMap().entries()).map(
              ([name, value]) => ({ name, value })
            )
          },
          setAll(cookiesToSet) {
            const map = ensureLiveMap()
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                const isHostOnlyDelete =
                  cookieDomain &&
                  isSessionCookieName(name, storageKey) &&
                  !options?.domain &&
                  (options?.maxAge === 0 || value === '')
                cookieStore.set(
                  name,
                  value,
                  hardenSessionCookieOptions(
                    {
                      ...options,
                      ...(!isHostOnlyDelete && cookieDomain
                        ? { domain: cookieDomain }
                        : {})
                    },
                    siteUrl || requestHost
                  )
                )
                if (!isHostOnlyDelete) {
                  if (!value || options?.maxAge === 0) {
                    map.delete(name)
                  } else {
                    map.set(name, value)
                  }
                }
              })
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
