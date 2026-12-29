/**
 * Auth proxy: caches user roles for UI navigation only; data access is still
 * enforced by API checks and RLS.
 */

import { createHash, timingSafeEqual } from 'node:crypto'
import { getRuntimeProfile } from '@tacticus/app-core/runtime-profile'

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import {
  checkSessionAssurance,
  getCurrentUserWithAssurance
} from '@/app/lib/auth'
import {
  buildChallengePath,
  MFA_AAL1_RECHECK_MS,
  MFA_CHALLENGE_PATH
} from '@/app/lib/auth/mfa'
import { appCache } from '@tacticus/app-core/app-cache'
import { createComponentLogger } from '@/app/lib/logging'
import { API_URLS } from '@tacticus/app-core/api-constants'
import { authConfig } from '@/app/lib/auth/config'
import {
  createServerSessionCookieHandler,
  isSessionCookieName,
  NO_STORE_AUTH_HEADERS,
  parseCookieEntries,
  reconcileSessionCookies,
  resolveSessionCookieDomain,
  type CookieEntry,
  type ReconciledSessionCookies
} from '@/app/lib/auth/session-cookies'
import { boundMap } from '@/app/lib/middleware/bounded-map'
import { getClientIp } from '@/app/lib/middleware/client-ip'
import {
  AUTH_RESET_COOKIE,
  AUTH_RESET_VERSION
} from '@/app/lib/auth/reset-session'
import { resolveProxySupabaseUrls } from '@/app/lib/auth/proxy-supabase-url'
import type { AppUser } from '@/app/types'
import type { CookieOptions } from '@supabase/ssr'

const logger = createComponentLogger('proxy')

// Auth-route rate limit: the proxy runs on Node with `react-server`, so app-cache's shared Redis counter
// holds across replicas. The Map is only the fail-open fallback.
const edgeRateLimits = new Map<string, { count: number; resetTime: number }>()
const EDGE_RATE_LIMIT_MAX_ENTRIES = 10_000
const EDGE_RATE_LIMIT_SWEEP_BATCH = 100
const AUTH_RATE_LIMIT = { max: 10, windowMs: 60 * 1000 } // 10 requests per minute per IP

// Kept in sync with the headers() entry in next.config.js so either path emits one policy.
const STRICT_TRANSPORT_SECURITY = 'max-age=63072000; includeSubDomains; preload'
const EDGE_RATE_LIMIT_KEY_PREFIX = 'ratelimit:proxy-auth'
const PROXY_TIMING = {
  AUTH_TIMEOUT: 10_000,
  ROLE_CACHE_TTL: 5 * 60 * 1000,
  // Wider than @supabase/auth-js EXPIRY_MARGIN_MS (90s) so proxy refreshes before a
  // downstream Server Component can hit the read-only cookie refresh boundary.
  REFRESH_MARGIN_MS: 2 * 60 * 1000
} as const

const BLOCKED_USER_AGENTS = [
  'python-requests',
  'go-http-client',
  'curl',
  'wget',
  'postmanruntime',
  'httpie'
]

const BOT_USER_AGENTS = [
  'discordbot',
  'twitterbot',
  'facebookexternalhit',
  'linkedinbot',
  'slackbot',
  'telegrambot',
  'whatsapp',
  'applebot'
]

const OG_DOMAIN =
  process.env.NEXT_PUBLIC_DOMAIN || 'https://tacticusanalytics.com'

const OG_PROTECTED_PATHS: Record<
  string,
  { title: string; description: string }
> = {
  '/home': {
    title: 'Tacticus Analytics - Professional Guild Raid Tracker',
    description:
      'Real-time token tracking, battle analytics, and meta analysis for Warhammer 40,000: Tacticus guild raids.'
  }
}

/**
 * Paths that require auth; the top-level catch uses it for redirect-vs-passthrough.
 * Enumerates every top-level segment of `app/(dashboard)/` so a new dashboard
 * route group cannot ship unauthenticated; tests/unit/auth/proxy-hardening.test.ts
 * fails when the two drift apart.
 */
const PROTECTED_PATHS = [
  '/home',
  '/achievements',
  '/admin',
  '/api-keys',
  '/boss',
  '/boss-assignments',
  '/boss-playbooks',
  '/clusters',
  '/dashboard',
  '/error-codes',
  '/error-monitoring',
  '/goals',
  '/guild-management',
  '/guild-ops',
  '/guild-settings',
  '/guild-teams',
  '/guild-trends',
  '/leaderboards',
  '/members',
  '/meta-atlas',
  '/player-performance',
  '/player-stats',
  '/profile',
  '/replays',
  '/roster',
  '/roster-development',
  '/settings',
  '/token-usage',
  '/votlw',
  '/war-explorer',
  '/war-room',
  '/wars'
]

/**
 * Shared edge limiter for /api/auth/*. Fails open to a per-pod Map: locking
 * everyone out of login during a Redis blip is worse than a per-pod ceiling.
 */
async function checkEdgeRateLimit(clientId: string): Promise<{
  allowed: boolean
  remaining: number
}> {
  try {
    const hit = await appCache.incrFixedWindow(
      `${EDGE_RATE_LIMIT_KEY_PREFIX}:${clientId}`,
      Math.ceil(AUTH_RATE_LIMIT.windowMs / 1000)
    )
    // null means the distributed backend errored; anything else is authoritative.
    if (hit !== null) {
      if (hit.count > AUTH_RATE_LIMIT.max) {
        return { allowed: false, remaining: 0 }
      }
      return {
        allowed: true,
        remaining: Math.max(0, AUTH_RATE_LIMIT.max - hit.count)
      }
    }
  } catch {
    // Treated like an outage: fall through to the per-pod counter.
  }
  return checkEdgeRateLimitInMemory(clientId)
}

/** Keyed on caller input, so a burst of distinct IPs would grow without bound. */
function rememberEdgeRateLimit(
  clientId: string,
  record: { count: number; resetTime: number }
): void {
  boundMap(
    edgeRateLimits,
    EDGE_RATE_LIMIT_MAX_ENTRIES,
    (entry, now) => now > entry.resetTime,
    EDGE_RATE_LIMIT_SWEEP_BATCH
  )
  edgeRateLimits.set(clientId, record)
}

function checkEdgeRateLimitInMemory(clientId: string): {
  allowed: boolean
  remaining: number
} {
  const now = Date.now()
  const record = edgeRateLimits.get(clientId)

  if (!record || now > record.resetTime) {
    rememberEdgeRateLimit(clientId, {
      count: 1,
      resetTime: now + AUTH_RATE_LIMIT.windowMs
    })
    return { allowed: true, remaining: AUTH_RATE_LIMIT.max - 1 }
  }

  if (record.count >= AUTH_RATE_LIMIT.max) {
    return { allowed: false, remaining: 0 }
  }

  record.count++
  return { allowed: true, remaining: AUTH_RATE_LIMIT.max - record.count }
}

type SessionCacheEntry = {
  user: AppUser | null
  /** Set only for a token whose assurance level is aal2; such a decision cannot get stricter. */
  mfaPassed: boolean
  /** When the auth server last confirmed this decision. */
  checkedAt: number
  expiry: number
}

type SessionState = {
  user: AppUser | null
  /** The account has a verified factor and this session has not passed the code challenge. */
  mfaRequired: boolean
}

const sessionCache = new Map<string, SessionCacheEntry>()
const MAX_CACHE_SIZE = 1000

function toTokenCacheFingerprint(token: string): string {
  if (!token) return token
  return createHash('sha256').update(token).digest('hex')
}

function readRequestCookieEntries(request: NextRequest): CookieEntry[] {
  const rawHeader = request.headers.get('cookie')
  if (rawHeader) {
    return parseCookieEntries(rawHeader)
  }
  return request.cookies.getAll()
}

function getChunkedCookieValueFromEntries(
  entries: readonly CookieEntry[],
  baseCookieName: string
): string | null {
  // Match @supabase/ssr combineChunks: read sequential .0, .1, ... chunks and
  // stop at the first missing or empty chunk so orphan suffixes cannot desync.
  const byName = new Map<string, string>()
  for (const entry of entries) {
    byName.set(entry.name, entry.value)
  }
  const chunks: string[] = []
  for (let index = 0; ; index++) {
    const chunk = byName.get(`${baseCookieName}.${index}`)
    if (!chunk) {
      break
    }
    chunks.push(chunk)
  }

  return chunks.length > 0 ? chunks.join('') : null
}

function getChunkedCookieValue(
  request: NextRequest,
  baseCookieName: string
): string | null {
  const reconciled = reconcileSessionCookies(
    readRequestCookieEntries(request),
    baseCookieName
  )
  return getChunkedCookieValueFromEntries(reconciled.entries, baseCookieName)
}

const getSessionCacheKeyFromReconciled = (
  request: NextRequest,
  reconciled: ReconciledSessionCookies
): string | null => {
  // Hash the entire token and match @supabase/ssr combineChunks precedence:
  // unchunked cookie first, then sequential .0, .1, ... chunks, after
  // reconciling any duplicate session cookies to the freshest copy.
  const storageKey = authConfig.session.storageKey
  const ssrAuthToken = reconciled.entries.find(
    (entry) => entry.name === storageKey
  )?.value
  if (ssrAuthToken) return 'ssr:' + toTokenCacheFingerprint(ssrAuthToken)

  const chunkedToken = getChunkedCookieValueFromEntries(
    reconciled.entries,
    storageKey
  )
  if (chunkedToken) return 'ssr-chunk:' + toTokenCacheFingerprint(chunkedToken)

  const accessToken = request.cookies.get('sb-access-token')?.value
  if (accessToken) return 'access:' + toTokenCacheFingerprint(accessToken)
  const refreshToken = request.cookies.get('sb-refresh-token')?.value
  if (refreshToken) return 'refresh:' + toTokenCacheFingerprint(refreshToken)

  const authHeader = request.headers.get('authorization')
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim()
    if (bearerToken) return 'auth:' + toTokenCacheFingerprint(bearerToken)
  }
  return null
}

const getSessionCacheKey = (request: NextRequest): string | null =>
  getSessionCacheKeyFromReconciled(
    request,
    reconcileSessionCookies(
      readRequestCookieEntries(request),
      authConfig.session.storageKey
    )
  )

const hasLegacyAuthCookies = (request: NextRequest): boolean => {
  return Boolean(
    request.cookies.get('sb-access-token')?.value ||
    request.cookies.get('sb-refresh-token')?.value
  )
}

const getCachedSession = (
  key: string | null
): SessionCacheEntry | undefined => {
  if (!key) return undefined
  const entry = sessionCache.get(key)
  if (!entry) return undefined
  if (Date.now() > entry.expiry) {
    sessionCache.delete(key)
    return undefined
  }
  return entry
}

const setCachedUser = (
  key: string | null,
  user: AppUser | null,
  state: { mfaPassed?: boolean; maxExpiryMs?: number | null } = {}
): void => {
  if (!key) return

  const now = Date.now()
  const defaultExpiry = now + PROXY_TIMING.ROLE_CACHE_TTL
  const expiry =
    state.maxExpiryMs !== undefined && state.maxExpiryMs !== null
      ? Math.min(defaultExpiry, state.maxExpiryMs)
      : defaultExpiry
  if (expiry <= now) return

  if (sessionCache.size >= MAX_CACHE_SIZE) {
    let cleaned = 0
    for (const [cacheKey, entry] of sessionCache.entries()) {
      if (now > entry.expiry) {
        sessionCache.delete(cacheKey)
        cleaned++
      }
      if (cleaned >= 100) break
    }

    // A burst of distinct keys expires nothing within the TTL, so evict the oldest to enforce MAX_CACHE_SIZE.
    if (sessionCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = sessionCache.keys().next().value
      if (oldestKey !== undefined) {
        sessionCache.delete(oldestKey)
      }
    }
  }

  sessionCache.set(key, {
    user,
    mfaPassed: state.mfaPassed ?? false,
    checkedAt: now,
    expiry
  })
}

const isAbortError = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false
  return (
    error.name === 'AbortError' ||
    error.message.toLowerCase().includes('aborted') ||
    error.message.includes('The operation was aborted')
  )
}

/** The auth server could not answer; the session is unknown, not signed out. */
class AuthUnavailableError extends Error {
  constructor() {
    super('Auth service unavailable')
    this.name = 'AuthUnavailableError'
  }
}

const runWithTimeout = async <T>(
  operation: (signal: AbortSignal) => PromiseLike<T>,
  timeoutMs: number
): Promise<T> => {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await operation(controller.signal)
  } finally {
    clearTimeout(timeoutId)
  }
}

// Static assets at the root of `public/`, outside any `public/<dir>/`.
const ROOT_STATIC_ASSETS = new Set(['/favicon.svg', '/grid.svg'])

function isFrameworkStaticPath(pathname: string): boolean {
  const normalized = pathname.toLowerCase()
  return (
    normalized.startsWith('/_next/static/') ||
    normalized === '/_next/image' ||
    normalized.startsWith('/_next/image/') ||
    normalized === '/favicon.ico' ||
    ROOT_STATIC_ASSETS.has(normalized) ||
    // `.svg` is static only inside known asset dirs, or any route could skip the proxy by appending `.svg`.
    ((normalized.startsWith('/images/') || normalized.startsWith('/icons/')) &&
      normalized.endsWith('.svg'))
  )
}

/** One wrapper covers every exit: redirects, JSON denials and next() alike. */
function withTransportSecurity(
  request: NextRequest,
  response: NextResponse
): NextResponse {
  if (
    process.env.NODE_ENV === 'production' &&
    request.nextUrl.protocol === 'https:' &&
    !response.headers.has('Strict-Transport-Security')
  ) {
    response.headers.set('Strict-Transport-Security', STRICT_TRANSPORT_SECURITY)
  }
  return response
}

async function handleProxyRequest(request: NextRequest) {
  if (getRuntimeProfile() === 'desktop') {
    const expected = process.env.DESKTOP_TRANSPORT_KEY
    const supplied = request.headers.get('x-desktop-transport')
    if (
      !expected ||
      !/^[a-f0-9]{64}$/.test(expected) ||
      !supplied ||
      supplied.length !== expected.length ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
    ) {
      return NextResponse.json(
        { error: 'Local transport denied' },
        { status: 403 }
      )
    }
    // Hosted credential forms must never receive a root game key in desktop mode.
    let path: string
    try {
      path = decodeURIComponent(request.nextUrl.pathname).replace(/\/+$/, '')
    } catch {
      return NextResponse.json({ error: 'Invalid local path' }, { status: 400 })
    }
    if (
      path.startsWith('/api/onboarding/') ||
      path === '/api/onboarding' ||
      path === '/api/profile/change-player-id' ||
      /^\/api\/(?:admin\/)?(?:player-api-key|validate-api-key)(?:\/|$)/.test(
        path
      ) ||
      /^\/api\/(?:guild|player|members)\/(?:test|validate|update|replace|request)-api-key(?:\/|$)/.test(
        path
      )
    ) {
      return NextResponse.json(
        {
          error: 'Use File → Game connection for native credential operations.'
        },
        { status: 409, headers: { 'cache-control': 'no-store' } }
      )
    }
    if (
      [
        '/auth/login',
        '/auth/signup',
        '/auth/forgot-password',
        '/auth/reset-password',
        MFA_CHALLENGE_PATH,
        '/login'
      ].includes(path)
    )
      return NextResponse.redirect(new URL('/desktop/setup', request.url))
    if (path === '/onboarding' || path.startsWith('/onboarding/'))
      return NextResponse.redirect(
        new URL('/desktop/connection-help', request.url)
      )
  }
  const rawPathname = request.nextUrl.pathname
  const isResetRoute = rawPathname.startsWith('/auth/reset-session')
  const isAuthCallback = rawPathname.startsWith('/auth/callback')

  if (isFrameworkStaticPath(rawPathname)) {
    return NextResponse.next()
  }

  const pathname = rawPathname
  const finalize = (response: NextResponse): NextResponse => response

  if (
    process.env.NODE_ENV === 'production' &&
    AUTH_RESET_VERSION &&
    !isResetRoute &&
    !isAuthCallback
  ) {
    const resetCookie = request.cookies.get(AUTH_RESET_COOKIE)?.value
    if (resetCookie !== AUTH_RESET_VERSION && hasLegacyAuthCookies(request)) {
      const redirectUrl = new URL('/auth/reset-session', request.url)
      const returnPath = `${pathname}${request.nextUrl.search}`
      redirectUrl.searchParams.set('next', returnPath)
      redirectUrl.searchParams.set('v', AUTH_RESET_VERSION)
      return NextResponse.redirect(redirectUrl)
    }
  }

  const ogMeta = OG_PROTECTED_PATHS[pathname]
  if (ogMeta) {
    const ua = request.headers.get('user-agent')?.toLowerCase() || ''
    if (BOT_USER_AGENTS.some((bot) => ua.includes(bot))) {
      const html = `<!DOCTYPE html>
<html><head>
<title>${ogMeta.title}</title>
<meta property="og:type" content="website" />
<meta property="og:url" content="${OG_DOMAIN}${pathname}" />
<meta property="og:title" content="${ogMeta.title}" />
<meta property="og:description" content="${ogMeta.description}" />
<meta property="og:image" content="${OG_DOMAIN}/WarpForgedDashboard.png" />
<meta property="og:image:width" content="1536" />
<meta property="og:image:height" content="1024" />
<meta property="og:site_name" content="Tacticus Analytics" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${ogMeta.title}" />
<meta name="twitter:description" content="${ogMeta.description}" />
<meta name="twitter:image" content="${OG_DOMAIN}/WarpForgedDashboard.png" />
</head><body></body></html>`
      return new NextResponse(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      })
    }
  }

  if (pathname.startsWith('/api/auth/')) {
    const userAgent = request.headers.get('user-agent')?.toLowerCase() || ''
    const clientIp = getClientIp(request)

    for (const blocked of BLOCKED_USER_AGENTS) {
      if (userAgent.includes(blocked)) {
        logger.warn(
          `[Proxy] Blocked user agent on auth: ${blocked} from ${clientIp}`
        )
        return NextResponse.json({ error: 'Request blocked' }, { status: 403 })
      }
    }

    if (!userAgent || userAgent.length < 10) {
      logger.warn(`[Proxy] Blocked missing/short UA on auth from ${clientIp}`)
      return NextResponse.json({ error: 'Request blocked' }, { status: 403 })
    }

    const rateLimit = await checkEdgeRateLimit(`edge:auth:${clientIp}`)
    if (!rateLimit.allowed) {
      logger.warn(`[Proxy] Rate limit exceeded for ${clientIp} on ${pathname}`)
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      )
    }
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.next()
  }

  try {
    const nonce = btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))
    )

    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)

    const isDevelopment = process.env.NODE_ENV === 'development'
    const proxySupabaseUrls = resolveProxySupabaseUrls()
    const tacticusOrigin = new URL(API_URLS.TACTICUS.BASE).origin
    const sentryOrigin = 'https://o4510697646194688.ingest.us.sentry.io'
    const connectSrcValues = [
      "'self'",
      proxySupabaseUrls.httpSupabaseOrigin,
      proxySupabaseUrls.wsSupabaseOrigin,
      tacticusOrigin,
      sentryOrigin
    ].join(' ')

    const cspHeader = isDevelopment
      ? `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; media-src 'self'; connect-src ${connectSrcValues}; frame-src 'self'; frame-ancestors 'none';`
      : `default-src 'self'; script-src 'self' 'nonce-${nonce}' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; media-src 'self'; connect-src ${connectSrcValues}; frame-src 'self'; frame-ancestors 'none';`

    // Next reads the request CSP to nonce its generated scripts.
    requestHeaders.set('Content-Security-Policy', cspHeader)
    let response = NextResponse.next({
      request: { headers: requestHeaders }
    })
    response.headers.set('Content-Security-Policy', cspHeader)

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      logger.error('[Proxy] Missing required Supabase environment variables')
      if (request.nextUrl.pathname.startsWith('/auth')) {
        return response
      }
      return NextResponse.redirect(
        new URL('/auth/error?error=configuration', request.url)
      )
    }

    // In-cluster Supabase URL avoids hairpinning through the public URL; the public
    // URL still drives CSP and the storageKey, so sessions are unaffected.
    const authSupabaseUrl = proxySupabaseUrls.authSupabaseUrl

    // Cookie domain only when the request host belongs to the configured apex
    // (cross-subdomain auth); loopback and foreign hosts use a host-only cookie.
    const hostname = request.nextUrl.hostname
    const cookieDomain = resolveSessionCookieDomain(hostname)
    const storageKey = authConfig.session.storageKey
    const initialReconciled = reconcileSessionCookies(
      readRequestCookieEntries(request),
      storageKey
    )
    const cookieHandler = createServerSessionCookieHandler({
      storageKey,
      initialReconciled,
      cookieDomain,
      hostOrOrigin: hostname
    })

    const rebuildNextResponseWithRequestCookies = () => {
      const nextRequestHeaders = new Headers(request.headers)
      nextRequestHeaders.set('x-nonce', nonce)
      nextRequestHeaders.set('Content-Security-Policy', cspHeader)

      const previousSetCookies = response.headers.getSetCookie()
      const previousHeaders = new Headers(response.headers)

      response = NextResponse.next({
        request: { headers: nextRequestHeaders }
      })

      previousHeaders.forEach((value, key) => {
        const lower = key.toLowerCase()
        if (lower === 'set-cookie' || lower.startsWith('x-middleware-')) {
          return
        }
        response.headers.set(key, value)
      })
      for (const cookieHeader of previousSetCookies) {
        response.headers.append('Set-Cookie', cookieHeader)
      }
    }

    const syncForwardedCookiesAndEmit = (plan: {
      setCookieHeaders: string[]
      responseHeaders: Record<string, string>
      liveCookies: CookieEntry[]
      removedNames: string[]
      writtenNames?: ReadonlySet<string>
    }) => {
      // Remove stale/obsolete session cookie names first, then re-apply every live
      // session cookie (including unchanged surviving chunks) so downstream Server
      // Components receive the complete deduplicated session.
      for (const name of initialReconciled.allSessionCookieNames) {
        try {
          request.cookies.delete(name)
        } catch {
          // Ignore missing cookie names.
        }
      }
      for (const name of plan.removedNames) {
        try {
          request.cookies.delete(name)
        } catch {
          // Ignore missing cookie names.
        }
      }
      for (const cookie of plan.liveCookies) {
        if (
          isSessionCookieName(cookie.name, storageKey) ||
          plan.writtenNames?.has(cookie.name)
        ) {
          try {
            request.cookies.set(cookie.name, cookie.value)
          } catch (cookieError) {
            logger.error({ err: cookieError }, 'Cookie setting error')
          }
        }
      }

      rebuildNextResponseWithRequestCookies()

      for (const [key, value] of Object.entries(plan.responseHeaders)) {
        response.headers.set(key, value)
      }
      // Replace Set-Cookie headers with the full canonical ordered list from cookieHandler
      // so later mutations (such as signOut after refresh) supersede earlier writes cleanly.
      response.headers.delete('Set-Cookie')
      for (const serialized of plan.setCookieHeaders) {
        response.headers.append('Set-Cookie', serialized)
      }
    }

    const redirectWithSession = (target: URL | string): NextResponse => {
      const redirectResponse = NextResponse.redirect(target)
      const setCookies = response.headers.getSetCookie()
      if (setCookies.length > 0) {
        for (const cookieHeader of setCookies) {
          redirectResponse.headers.append('Set-Cookie', cookieHeader)
        }
        for (const [key, fallbackValue] of Object.entries(
          NO_STORE_AUTH_HEADERS
        )) {
          redirectResponse.headers.set(
            key,
            response.headers.get(key) ?? fallbackValue
          )
        }
      }
      return redirectResponse
    }

    const instantiateSupabase = (signal?: AbortSignal) => {
      const cookies = {
        getAll(): { name: string; value: string }[] {
          return cookieHandler.getAll()
        },
        setAll(
          cookiesToSet: {
            name: string
            value: string
            options: CookieOptions
          }[],
          headers: Record<string, string>
        ) {
          const plan = cookieHandler.applySetAll(cookiesToSet, headers)
          syncForwardedCookiesAndEmit({
            ...plan,
            writtenNames: new Set(cookiesToSet.map((cookie) => cookie.name))
          })
        }
      }

      const supabaseOptions = {
        auth: {
          storageKey
        },
        ...(cookieDomain ? { cookieOptions: { domain: cookieDomain } } : {}),
        cookies,
        ...(signal
          ? {
              global: {
                fetch: (input: RequestInfo | URL, init?: RequestInit) => {
                  const finalInit: RequestInit = {
                    ...init,
                    signal: init?.signal ?? signal
                  }
                  return fetch(input, finalInit)
                }
              }
            }
          : {})
      } satisfies Parameters<typeof createServerClient>[2]

      return createServerClient(authSupabaseUrl, supabaseKey, supabaseOptions)
    }

    const healDuplicateSessionCookiesIfNeeded = (
      hasVerifiedSession: boolean
    ) => {
      if (!hasVerifiedSession) return
      const plan = cookieHandler.buildDuplicateHealPlan()
      if (!plan) return
      syncForwardedCookiesAndEmit(plan)
    }

    const isAuthRoute = pathname.startsWith('/auth')
    const isOnboardingRoute = pathname.startsWith('/onboarding')
    const requireDiscordLink =
      process.env.NEXT_PUBLIC_REQUIRE_DISCORD_LINK === 'true' &&
      process.env.NEXT_PUBLIC_ENABLE_DISCORD_AUTH === 'true'

    const isProtectedRoute = PROTECTED_PATHS.some((path) =>
      pathname.startsWith(path)
    )

    const sessionCacheKey = getSessionCacheKeyFromReconciled(
      request,
      initialReconciled
    )
    const sessionExpiresAtMs =
      initialReconciled.expiresAt !== null
        ? initialReconciled.expiresAt * 1000
        : null
    const maxCacheExpiryMs =
      sessionExpiresAtMs !== null
        ? sessionExpiresAtMs - PROXY_TIMING.REFRESH_MARGIN_MS
        : null

    // One decision per request: the role cache for aal2 and signed-out tokens, re-checked
    // every MFA_AAL1_RECHECK_MS for signed-in aal1 tokens so enrolling elsewhere is noticed.
    // Never cached: an auth outage (caching "signed out" would strand a valid session after
    // recovery), a pending challenge (a removed factor must release the session at once),
    // or a token inside PROXY_TIMING.REFRESH_MARGIN_MS of expiry (proxy must refresh before
    // downstream Server Components hit their read-only cookie boundary).
    const loadSession = async (): Promise<SessionState> => {
      const needsProactiveRefresh =
        sessionExpiresAtMs !== null &&
        sessionExpiresAtMs - Date.now() < PROXY_TIMING.REFRESH_MARGIN_MS

      const cached = needsProactiveRefresh
        ? undefined
        : getCachedSession(sessionCacheKey)
      if (cached) {
        const needsRecheck =
          !cached.mfaPassed &&
          cached.user !== null &&
          Date.now() - cached.checkedAt >= MFA_AAL1_RECHECK_MS
        if (!needsRecheck) return { user: cached.user, mfaRequired: false }

        const check = await runWithTimeout(
          (signal) => checkSessionAssurance(instantiateSupabase(signal)),
          PROXY_TIMING.AUTH_TIMEOUT
        )
        // Keep the entry unconfirmed, so the first request after recovery checks again.
        if (check.unavailable) throw new AuthUnavailableError()
        if (check.authenticated && !check.mfaRequired) {
          cached.checkedAt = Date.now()
          return { user: cached.user, mfaRequired: false }
        }
        if (sessionCacheKey) sessionCache.delete(sessionCacheKey)
      }

      const result = await runWithTimeout(async (signal) => {
        const supabase = instantiateSupabase(signal)
        const sessionResult = await getCurrentUserWithAssurance(supabase)
        if (
          !sessionResult.unavailable &&
          (sessionResult.user !== null || sessionResult.mfaRequired) &&
          !cookieHandler.didWriteSessionCookies &&
          needsProactiveRefresh
        ) {
          // Access token is inside PROXY_TIMING.REFRESH_MARGIN_MS (120s) but not yet inside
          // auth-js's 90s auto-refresh margin: refresh here while cookies are writable.
          try {
            const { error: refreshError } = await supabase.auth.refreshSession()
            if (refreshError) {
              logger.warn(
                { error: refreshError.message },
                'Proactive proxy session refresh failed while access token still valid'
              )
            }
          } catch (refreshErr) {
            logger.warn(
              { err: refreshErr },
              'Proactive proxy session refresh threw while access token still valid'
            )
          }
        }
        return sessionResult
      }, PROXY_TIMING.AUTH_TIMEOUT)
      if (result.unavailable) throw new AuthUnavailableError()
      if (!result.mfaRequired && !cookieHandler.didWriteSessionCookies) {
        setCachedUser(sessionCacheKey, result.user, {
          mfaPassed: result.aal === 'aal2',
          maxExpiryMs: maxCacheExpiryMs
        })
      }
      return { user: result.user, mfaRequired: result.mfaRequired }
    }

    const maybeHandleOnboardingRedirect = (
      currentUser: AppUser | null
    ): NextResponse | null => {
      if (!currentUser) return null

      const requiresOnboarding =
        currentUser.role === 'onboarding' || !currentUser.profile

      if (requiresOnboarding && !isOnboardingRoute && !isAuthRoute) {
        return redirectWithSession(new URL('/onboarding', request.url))
      }

      // Linked leaders change guild from the dashboard; the page enforces membership itself.
      if (
        !requiresOnboarding &&
        isOnboardingRoute &&
        pathname !== '/onboarding/dashboard'
      ) {
        return redirectWithSession(new URL('/', request.url))
      }

      return null
    }

    if (!isProtectedRoute) {
      if (!isAuthRoute) {
        let userForOnboarding: AppUser | null | undefined
        let challengePending = false

        if (sessionCacheKey) {
          try {
            const session = await loadSession()
            userForOnboarding = session.user
            challengePending = session.mfaRequired
            healDuplicateSessionCookiesIfNeeded(
              userForOnboarding !== null || challengePending
            )
          } catch (error) {
            logger.warn(
              { err: error },
              'Non-protected onboarding auth lookup failed'
            )
            userForOnboarding = null
          }
        }

        // The onboarding page needs a signed-in session; a session still owing a code goes to the challenge.
        if (challengePending && isOnboardingRoute) {
          return redirectWithSession(
            new URL(
              buildChallengePath(`${pathname}${request.nextUrl.search}`),
              request.url
            )
          )
        }

        // Off protected routes, only bounce completed users off /onboarding; profileless users need public pages.
        if (userForOnboarding !== undefined && isOnboardingRoute) {
          const onboardingRedirect =
            maybeHandleOnboardingRedirect(userForOnboarding)
          if (onboardingRedirect) return onboardingRedirect
        }
      }

      return finalize(response)
    }

    if (isAuthRoute) {
      return finalize(response)
    }

    let user: AppUser | null = null

    try {
      const session = await loadSession()
      user = session.user
      healDuplicateSessionCookiesIfNeeded(
        user !== null || session.mfaRequired
      )

      if (session.mfaRequired) {
        // Password or OAuth got this far; a verified factor still needs its code before any
        // signed-in page. The challenge page is an /auth route, so this cannot loop.
        return redirectWithSession(
          new URL(
            buildChallengePath(`${pathname}${request.nextUrl.search}`),
            request.url
          )
        )
      }
    } catch (authError) {
      const errorMessage =
        authError instanceof Error ? authError.message : 'Unknown error'

      if (
        authError instanceof AuthUnavailableError ||
        isAbortError(authError) ||
        errorMessage.includes('fetch failed') ||
        errorMessage.includes('socket') ||
        errorMessage.includes('timeout')
      ) {
        // Availability tradeoff: if auth is briefly unreachable, pass with
        // X-Auth-Retry=true instead of redirect-looping. Safe because session-scoped
        // db() fails closed: a degraded page, not leaked data.
        logger.warn(
          { error: errorMessage },
          'Network error during auth check, allowing retry'
        )
        response.headers.set('X-Auth-Retry', 'true')
        return finalize(response)
      }

      logger.error({ err: authError }, 'Auth check failed')
      const redirectUrl = new URL('/auth/login', request.url)
      redirectUrl.searchParams.set(
        'redirectTo',
        `${pathname}${request.nextUrl.search}`
      )
      redirectUrl.searchParams.set('error', 'auth_failed')
      return redirectWithSession(redirectUrl)
    }

    if (!user) {
      const redirectUrl = new URL('/auth/login', request.url)
      redirectUrl.searchParams.set(
        'redirectTo',
        `${pathname}${request.nextUrl.search}`
      )
      return redirectWithSession(redirectUrl)
    }

    const onboardingRedirect = maybeHandleOnboardingRedirect(user)
    if (onboardingRedirect) return onboardingRedirect

    if (requireDiscordLink && !pathname.startsWith('/profile')) {
      try {
        const supabaseForIdentity = instantiateSupabase()
        const {
          data: { user: authUser }
        } = await supabaseForIdentity.auth.getUser()
        const hasDiscordIdentity = Boolean(
          authUser?.identities?.some(
            (identity) => identity.provider === 'discord'
          )
        )

        if (!hasDiscordIdentity) {
          const redirectUrl = new URL('/profile', request.url)
          const returnPath = `${pathname}${request.nextUrl.search}`
          redirectUrl.searchParams.set('linkRequired', 'discord')
          redirectUrl.searchParams.set('redirectTo', returnPath)
          logger.info(
            { userId: user.id, returnPath },
            'Discord link required, redirecting user'
          )
          const redirectResponse = redirectWithSession(redirectUrl)
          redirectResponse.headers.set('X-Discord-Link-Required', '1')
          return redirectResponse
        }
      } catch (identityError) {
        logger.warn(
          { err: identityError },
          'Discord link check failed, allowing request'
        )
      }
    }

    // `/api-keys` is not rank-gated: any member may update their guild's key (Remove
    // is officer+ server-side), and roster sync can lag a real officer's rank.
    const officerPaths = ['/token-usage', '/settings']
    const isOfficerPath = officerPaths.some((path) => pathname.startsWith(path))

    const normalizedRole = user.role?.toLowerCase() ?? 'member'

    const isGuildManagement =
      pathname.startsWith('/guild-management') ||
      pathname.startsWith('/members')
    if (isGuildManagement) {
      const allowedGuildRoles = new Set(['officer', 'leader', 'admin'])
      if (!allowedGuildRoles.has(normalizedRole)) {
        return redirectWithSession(
          new URL(
            `/unauthorized?required=officer&current=${user.role}`,
            request.url
          )
        )
      }
    }

    // `/guild-api-keys` gates itself in-page and is deliberately not in PROTECTED_PATHS.
    if (isOfficerPath) {
      const officerRoles = new Set(['officer', 'leader', 'admin'])
      if (!officerRoles.has(normalizedRole)) {
        return redirectWithSession(
          new URL(
            `/unauthorized?required=officer&current=${user.role}`,
            request.url
          )
        )
      }
    }

    return finalize(response)
  } catch (error) {
    logger.error({ err: error }, 'Unexpected error')

    const isProtectedPath = PROTECTED_PATHS.some((path) =>
      request.nextUrl.pathname.startsWith(path)
    )

    if (!isProtectedPath) {
      return NextResponse.next()
    }

    return NextResponse.redirect(
      new URL('/auth/error?error=proxy_error', request.url)
    )
  }
}

export default async function proxy(
  request: NextRequest
): Promise<NextResponse> {
  return withTransportSecurity(request, await handleProxyRequest(request))
}

export const config = {
  matcher: ['/:path*']
}

export const __internal = {
  PROTECTED_PATHS,
  sessionCache,
  setCachedUser,
  MAX_CACHE_SIZE,
  edgeRateLimits,
  checkEdgeRateLimitInMemory,
  EDGE_RATE_LIMIT_MAX_ENTRIES,
  STRICT_TRANSPORT_SECURITY,
  resolveSessionCookieDomain,
  toTokenCacheFingerprint,
  getChunkedCookieValue,
  getSessionCacheKey
}
