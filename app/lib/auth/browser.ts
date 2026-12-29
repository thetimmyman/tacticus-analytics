'use client'

import {
  createBrowserClient as createSupabaseBrowserClient,
  type CookieOptions
} from '@supabase/ssr'
import type { Database } from '@tacticus/app-core/types'
import {
  createClient as createSupabaseDataClient,
  processLock,
  type SupabaseClient,
  type SupabaseClientOptions
} from '@supabase/supabase-js'
import { authConfig } from './config'
import {
  buildHostOnlyCookieClearOptions,
  isLoopbackOrigin,
  isSessionCookieName,
  parseCookieEntries,
  reconcileSessionCookies,
  resolveSessionCookieDomain,
  serializeSessionCookie,
  SESSION_COOKIE_MAX_AGE_SECONDS
} from './session-cookies'

/**
 * Fallback WebSocket constructor passed to RealtimeClient only when
 * `globalThis.WebSocket` is unavailable (for example, restricted WebViews or
 * crawlers). Prevents synchronous throws during Supabase client construction
 * while failing explicitly if Realtime ever attempts to open a socket.
 */
class UnavailableWebSocketTransport {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3

  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3
  readonly readyState = 3
  readonly url = ''
  readonly protocol = ''
  onopen = null
  onmessage = null
  onclose = null
  onerror = null

  constructor() {
    throw new Error('WebSocket is not available in this environment.')
  }

  close(): void {}
  send(): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
}

function getRealtimeFallbackOptions(): Pick<
  SupabaseClientOptions<'public'>,
  'realtime'
> {
  try {
    if (typeof globalThis.WebSocket === 'function') {
      return {}
    }
  } catch {
    // Restricted WebViews or sandboxed iframes can throw on WebSocket access.
  }

  return {
    realtime: {
      transport: UnavailableWebSocketTransport
    }
  }
}

// Build-time defaults; real env vars replace them at runtime.
const desktop = process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop'
const SUPABASE_URL =
  desktop && typeof window !== 'undefined'
    ? `${window.location.origin}/supabase`
    : process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'https://api.tacticusanalytics.com'
const SUPABASE_ANON_KEY = desktop
  ? 'desktop-public'
  : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key'

// Singleton: multiple instances cause token refresh storms.
let browserClientInstance: SupabaseClient<Database> | null = null

export async function settledProcessLock<R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const outcome = await processLock(name, acquireTimeout, async () => {
    try {
      return { success: true as const, value: await fn() }
    } catch (error) {
      return { success: false as const, error }
    }
  })

  if (!outcome.success) throw outcome.error
  return outcome.value
}

function resolveBrowserCookieOptions(): CookieOptions {
  if (typeof window === 'undefined') {
    return {
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production'
    }
  }

  const hostname = window.location.hostname
  const domain = resolveSessionCookieDomain(hostname)
  const secure =
    !isLoopbackOrigin(hostname) &&
    (window.location.protocol === 'https:' ||
      process.env.NODE_ENV === 'production')

  return {
    ...(domain ? { domain } : {}),
    path: '/',
    sameSite: 'lax',
    secure
  }
}

/**
 * Custom browser cookie adapter shared by every browser Supabase client:
 * - Reads raw `document.cookie` preserving duplicates and picks the freshest
 *   valid session so a leftover host-only copy cannot shadow a domain copy.
 * - Immediately heals duplicate/obsolete session cookies without signing out.
 * - Clears any host-only counterpart whenever a parent-domain session cookie
 *   is written or cleared.
 */
function createBrowserCookieMethods(
  storageKey: string,
  cookieOptions: CookieOptions
) {
  const cookieDomain = cookieOptions.domain
  const hostOrOrigin =
    typeof window !== 'undefined' ? window.location.hostname : undefined
  const hostOnlyClearOptions = buildHostOnlyCookieClearOptions(
    hostOrOrigin,
    cookieOptions.secure === true
  )
  const domainClearOptions: CookieOptions = {
    ...hostOnlyClearOptions,
    ...(cookieDomain ? { domain: cookieDomain } : {})
  }
  const domainWriteOptions: CookieOptions = {
    path: '/',
    sameSite: 'lax',
    httpOnly: false,
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
    ...cookieOptions
  }

  return {
    getAll(): Array<{ name: string; value: string }> {
      if (typeof document === 'undefined') return []
      const rawEntries = parseCookieEntries(document.cookie)
      const reconciled = reconcileSessionCookies(rawEntries, storageKey)

      if (
        reconciled.needsCleanup &&
        reconciled.winningSessionCookies.length > 0
      ) {
        if (cookieDomain) {
          // Clear host-only copies FIRST, then obsolete domain chunks, then write
          // the winning session on the parent domain so single-scope runtimes keep
          // the winning session and dual-scope browsers drop the host-only copy.
          for (const name of reconciled.allSessionCookieNames) {
            document.cookie = serializeSessionCookie(
              name,
              '',
              hostOnlyClearOptions
            )
          }
          for (const name of reconciled.obsoleteChunkNames) {
            document.cookie = serializeSessionCookie(
              name,
              '',
              domainClearOptions
            )
          }
          for (const cookie of reconciled.winningSessionCookies) {
            document.cookie = serializeSessionCookie(
              cookie.name,
              cookie.value,
              domainWriteOptions
            )
          }
        } else {
          for (const name of reconciled.obsoleteChunkNames) {
            document.cookie = serializeSessionCookie(
              name,
              '',
              hostOnlyClearOptions
            )
          }
        }
      }

      return reconciled.entries
    },
    setAll(
      cookiesToSet: Array<{
        name: string
        value: string
        options?: CookieOptions
      }>
    ) {
      if (typeof document === 'undefined') return

      const touchedSessionNames = new Set<string>()
      for (const cookie of cookiesToSet) {
        if (isSessionCookieName(cookie.name, storageKey)) {
          touchedSessionNames.add(cookie.name)
        }
      }

      if (cookieDomain && touchedSessionNames.size > 0) {
        for (const existing of parseCookieEntries(document.cookie)) {
          if (isSessionCookieName(existing.name, storageKey)) {
            touchedSessionNames.add(existing.name)
          }
        }
        for (const name of touchedSessionNames) {
          document.cookie = serializeSessionCookie(
            name,
            '',
            hostOnlyClearOptions
          )
        }
      }

      for (const { name, value, options } of cookiesToSet) {
        const isHostOnlyDelete =
          cookieDomain &&
          isSessionCookieName(name, storageKey) &&
          !options?.domain &&
          (options?.maxAge === 0 || value === '')
        if (isHostOnlyDelete) {
          // Already emitted above before any parent-domain write.
          continue
        }
        document.cookie = serializeSessionCookie(name, value, {
          path: '/',
          sameSite: 'lax',
          ...cookieOptions,
          ...options
        })
      }
    }
  }
}

export function createClient(): SupabaseClient<Database> {
  if (browserClientInstance) {
    return browserClientInstance
  }

  if (
    typeof window !== 'undefined' &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    throw new Error(
      'Missing required Supabase environment variables. Please check your configuration.'
    )
  }

  const cookieOptions = resolveBrowserCookieOptions()
  const cookies = createBrowserCookieMethods(
    authConfig.session.storageKey,
    cookieOptions
  )

  // Manage our own module singletons (isSingleton: false) so createClient() and
  // createStorageClient() never cross-contaminate @supabase/ssr's shared cache.
  browserClientInstance = createSupabaseBrowserClient<Database>(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      ...getRealtimeFallbackOptions(),
      isSingleton: false,
      global: {
        // No global `Prefer: return=representation`: `RETURNING *` hits column-grant-withheld
        // guild_config columns (42501). Opt in per call with .select('<explicit columns>').
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        }
      },
      cookieOptions,
      cookies,
      auth: {
        // Fixed key; the default derives from the Supabase URL hostname and breaks across hosts.
        storageKey: authConfig.session.storageKey,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        // processLock, not navigator.locks, which aborts under contention on mobile and breaks
        // sign-in. Its timeouts are retried by withTransientAuthRetry; weaker cross-tab refresh
        // coordination is accepted (auth-js tolerates concurrent refreshes).
        // Settle fn inside processLock so its internal queue promise cannot reject unhandled.
        lock: settledProcessLock
      }
    }
  )

  return browserClientInstance
}

export { createClient as createBrowserClient }

/**
 * Data-only client for high-fanout reads that resolve the session once, avoiding the per-request
 * getSession() lock queue. Its auth namespace is intentionally unavailable.
 */
export function createAuthenticatedDataClient(
  accessToken: () => Promise<string | null>
): SupabaseClient<Database> {
  return createSupabaseDataClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    ...getRealtimeFallbackOptions(),
    accessToken,
    global: {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      }
    }
  })
}

let storageClientInstance: SupabaseClient<Database> | null = null

/** Sets no Content-Type header so file uploads work. */
export function createStorageClient(): SupabaseClient<Database> {
  if (storageClientInstance) {
    return storageClientInstance
  }

  if (
    typeof window !== 'undefined' &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    throw new Error(
      'Missing required Supabase environment variables. Please check your configuration.'
    )
  }

  const cookieOptions = resolveBrowserCookieOptions()
  const cookies = createBrowserCookieMethods(
    authConfig.session.storageKey,
    cookieOptions
  )

  storageClientInstance = createSupabaseBrowserClient<Database>(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      ...getRealtimeFallbackOptions(),
      isSingleton: false,
      cookieOptions,
      cookies,
      auth: {
        storageKey: authConfig.session.storageKey,
        autoRefreshToken: false,
        persistSession: true,
        detectSessionInUrl: false,
        // Same lock as the main client so the two singletons coordinate in-process.
        lock: settledProcessLock
      }
    }
  )

  return storageClientInstance
}
