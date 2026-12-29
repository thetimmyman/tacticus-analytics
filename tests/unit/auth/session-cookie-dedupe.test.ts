import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createChunks, stringToBase64URL } from '@supabase/ssr'
import { authConfig } from '@/app/lib/auth/config'

const STORAGE_KEY = authConfig.session.storageKey

interface StoredCookie {
  name: string
  value: string
  domain: string
  hostOnly: boolean
  path: string
  secure: boolean
  sameSite: string
  expiresAtMs: number | null
}

/**
 * Minimal RFC 6265 dual-scope browser cookie jar. Unlike happy-dom's flat map,
 * real browsers keep host-only cookies (`hostOnly: true`) separate from parent
 * domain cookies (`Domain=.tacticusanalytics.com`, `hostOnly: false`) and send
 * both in `Cookie` / `document.cookie` in creation order.
 */
class DualScopeCookieJar {
  private entries: StoredCookie[] = []
  private readonly host: string
  private readonly isHttps: boolean

  constructor(url: string) {
    const parsed = new URL(url)
    this.host = parsed.hostname.toLowerCase()
    this.isHttps = parsed.protocol === 'https:'
  }

  private domainMatches(cookie: StoredCookie): boolean {
    if (cookie.hostOnly) return cookie.domain === this.host
    return (
      this.host === cookie.domain || this.host.endsWith(`.${cookie.domain}`)
    )
  }

  set(raw: string): void {
    const parts = raw.split(';').map((part) => part.trim())
    const [nameValue, ...attrs] = parts
    if (!nameValue) return
    const eq = nameValue.indexOf('=')
    if (eq <= 0) return
    const name = nameValue.slice(0, eq).trim()
    const value = nameValue.slice(eq + 1).trim()

    let domain = this.host
    let hostOnly = true
    let path = '/'
    let secure = false
    let sameSite = 'lax'
    let expiresAtMs: number | null = null

    for (const attr of attrs) {
      if (!attr) continue
      const attrEq = attr.indexOf('=')
      const attrName = (
        attrEq === -1 ? attr : attr.slice(0, attrEq)
      ).toLowerCase()
      const attrValue = attrEq === -1 ? '' : attr.slice(attrEq + 1).trim()

      if (attrName === 'domain' && attrValue) {
        const normalized = attrValue.toLowerCase().replace(/^\./, '')
        if (
          this.host !== normalized &&
          !this.host.endsWith(`.${normalized}`)
        ) {
          return
        }
        domain = normalized
        hostOnly = false
      } else if (attrName === 'path' && attrValue) {
        path = attrValue
      } else if (attrName === 'secure') {
        secure = true
      } else if (attrName === 'samesite' && attrValue) {
        sameSite = attrValue.toLowerCase()
      } else if (attrName === 'max-age') {
        const seconds = Number(attrValue)
        if (Number.isFinite(seconds)) {
          expiresAtMs = seconds <= 0 ? 0 : Date.now() + seconds * 1000
        }
      } else if (attrName === 'expires' && expiresAtMs === null) {
        const parsed = Date.parse(attrValue)
        if (!Number.isNaN(parsed)) {
          expiresAtMs = parsed
        }
      }
    }

    if (secure && !this.isHttps) return

    const matchIndex = this.entries.findIndex(
      (entry) =>
        entry.name === name &&
        entry.domain === domain &&
        entry.hostOnly === hostOnly &&
        entry.path === path
    )

    if (expiresAtMs !== null && expiresAtMs <= Date.now()) {
      if (matchIndex !== -1) {
        this.entries.splice(matchIndex, 1)
      }
      return
    }

    const updated: StoredCookie = {
      name,
      value,
      domain,
      hostOnly,
      path,
      secure,
      sameSite,
      expiresAtMs
    }

    if (matchIndex !== -1) {
      this.entries[matchIndex] = updated
    } else {
      this.entries.push(updated)
    }
  }

  get cookieHeader(): string {
    const now = Date.now()
    return this.entries
      .filter(
        (entry) =>
          this.domainMatches(entry) &&
          (!entry.secure || this.isHttps) &&
          (entry.expiresAtMs === null || entry.expiresAtMs > now)
      )
      .map((entry) => `${entry.name}=${entry.value}`)
      .join('; ')
  }

  snapshot(): StoredCookie[] {
    const now = Date.now()
    return this.entries
      .filter((entry) => entry.expiresAtMs === null || entry.expiresAtMs > now)
      .map((entry) => ({ ...entry }))
  }
}

function makeFakeJwt(expiresAtSec: number, sub = 'user-synthetic-1'): string {
  const header = stringToBase64URL(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = stringToBase64URL(
    JSON.stringify({
      sub,
      aud: 'authenticated',
      role: 'authenticated',
      aal: 'aal1',
      exp: expiresAtSec
    })
  )
  return `${header}.${payload}.signature`
}

function encodeSessionCookie(
  refreshToken: string,
  expiresAtSec: number,
  extraPadding = ''
): string {
  const session = {
    access_token: makeFakeJwt(expiresAtSec),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAtSec,
    refresh_token: refreshToken,
    user: {
      id: 'user-synthetic-1',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'synthetic@example.com',
      app_metadata: { provider: 'email' },
      user_metadata: extraPadding ? { padding: extraPadding } : {}
    }
  }
  return `base64-${stringToBase64URL(JSON.stringify(session))}`
}

function installDualScopeDocumentCookie(jar: DualScopeCookieJar): () => void {
  const originalDescriptor =
    Object.getOwnPropertyDescriptor(document, 'cookie') ??
    Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')

  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => jar.cookieHeader,
    set: (value: string) => jar.set(value)
  })

  return () => {
    if (originalDescriptor) {
      Object.defineProperty(document, 'cookie', originalDescriptor)
    } else {
      delete (document as unknown as { cookie?: string }).cookie
    }
  }
}

function stubWindowLocation(url: string): () => void {
  const parsed = new URL(url)
  const originalLocation = window.location
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      ...originalLocation,
      href: parsed.href,
      origin: parsed.origin,
      protocol: parsed.protocol,
      host: parsed.host,
      hostname: parsed.hostname,
      pathname: parsed.pathname,
      search: parsed.search
    }
  })
  return () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation
    })
  }
}

describe('browser auth clients prevent duplicate host-only session cookies', () => {
  const cleanups: Array<() => void> = []

  beforeEach(() => {
    vi.resetModules()
    vi.doUnmock('@supabase/ssr')
    vi.doUnmock('@/app/lib/auth/browser')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://api.tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-test-key')
    vi.stubEnv('NODE_ENV', 'production')
  })

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.()
    }
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('keeps createStorageClient and createBrowserClient isolated and both writing .tacticusanalytics.com cookies', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)
    const staleCookie = encodeSessionCookie('refresh-1', nowSec - 120)

    jar.set(
      `${STORAGE_KEY}=${staleCookie}; Domain=.tacticusanalytics.com; Path=/; Max-Age=3600; SameSite=Lax; Secure`
    )

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/auth/v1/token')) {
        return new Response(
          JSON.stringify({
            access_token: rotatedJwt,
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: rotatedExp,
            refresh_token: 'refresh-2',
            user: {
              id: 'user-synthetic-1',
              aud: 'authenticated',
              role: 'authenticated',
              email: 'synthetic@example.com'
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )

    const storageClient = browserMod.createStorageClient()
    const mainClient = browserMod.createBrowserClient()

    expect(storageClient).not.toBe(mainClient)

    const { data, error } = await mainClient.auth.getSession()
    expect(error).toBeNull()
    expect(data.session?.refresh_token).toBe('refresh-2')

    const cookies = jar.snapshot().filter((c) => c.name === STORAGE_KEY)
    expect(cookies).toHaveLength(1)
    expect(cookies[0]?.hostOnly).toBe(false)
    expect(cookies[0]?.domain).toBe('tacticusanalytics.com')
  })

  it('picks the fresher domain session over a stale host-only duplicate and clears the host-only copy without signing out', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const staleHostCookie = encodeSessionCookie('stale-6h-old', nowSec - 21_600)
    const freshDomainCookie = encodeSessionCookie('fresh-current', nowSec - 60)
    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)

    jar.set(`${STORAGE_KEY}=${staleHostCookie}; Path=/; SameSite=Lax; Secure`)
    jar.set(
      `${STORAGE_KEY}=${freshDomainCookie}; Domain=.tacticusanalytics.com; Path=/; Max-Age=3600; SameSite=Lax; Secure`
    )
    expect(jar.snapshot()).toHaveLength(2)

    const sentRefreshTokens: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.includes('/auth/v1/token')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            refresh_token?: string
          }
          if (body.refresh_token) sentRefreshTokens.push(body.refresh_token)
          return new Response(
            JSON.stringify({
              access_token: rotatedJwt,
              token_type: 'bearer',
              expires_in: 3600,
              expires_at: rotatedExp,
              refresh_token: 'rotated-next',
              user: {
                id: 'user-synthetic-1',
                aud: 'authenticated',
                role: 'authenticated',
                email: 'synthetic@example.com'
              }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response('{}', { status: 200 })
      })
    )

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )
    const client = browserMod.createBrowserClient()
    const { data, error } = await client.auth.getSession()

    expect(error).toBeNull()
    expect(sentRefreshTokens).toEqual(['fresh-current'])
    expect(data.session?.refresh_token).toBe('rotated-next')

    const remaining = jar.snapshot().filter((c) => c.name === STORAGE_KEY)
    expect(remaining).toHaveLength(1)
    expect(remaining[0]?.hostOnly).toBe(false)
    expect(remaining[0]?.domain).toBe('tacticusanalytics.com')
  })

  it('heals duplicate cookies immediately on read even when the fresher session is still valid, without signing out', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const staleHostCookie = encodeSessionCookie('stale-6h-old', nowSec - 21_600)
    const validDomainCookie = encodeSessionCookie('valid-now', nowSec + 1800)

    jar.set(`${STORAGE_KEY}=${staleHostCookie}; Path=/; SameSite=Lax; Secure`)
    jar.set(
      `${STORAGE_KEY}=${validDomainCookie}; Domain=.tacticusanalytics.com; Path=/; Max-Age=3600; SameSite=Lax; Secure`
    )
    expect(jar.snapshot()).toHaveLength(2)

    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: 'unexpected_refresh',
            error_description: 'fetch should not be called'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        )
    )
    vi.stubGlobal('fetch', fetchMock)

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )
    const client = browserMod.createBrowserClient()
    const { data, error } = await client.auth.getSession()

    expect(error).toBeNull()
    expect(data.session?.refresh_token).toBe('valid-now')
    expect(fetchMock).not.toHaveBeenCalled()

    const remaining = jar.snapshot().filter((c) => c.name === STORAGE_KEY)
    expect(remaining).toHaveLength(1)
    expect(remaining[0]?.hostOnly).toBe(false)
    expect(remaining[0]?.domain).toBe('tacticusanalytics.com')
  })

  it('promotes a newer host-only session to .tacticusanalytics.com and clears the host-only copy without signing out', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const staleDomainCookie = encodeSessionCookie('stale-domain', nowSec - 7200)
    const newerHostCookie = encodeSessionCookie('newer-host', nowSec + 1800)

    jar.set(
      `${STORAGE_KEY}=${staleDomainCookie}; Domain=.tacticusanalytics.com; Path=/; Max-Age=3600; SameSite=Lax; Secure`
    )
    jar.set(`${STORAGE_KEY}=${newerHostCookie}; Path=/; SameSite=Lax; Secure`)
    expect(jar.snapshot()).toHaveLength(2)

    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: 'unexpected_refresh' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        })
    )
    vi.stubGlobal('fetch', fetchMock)

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )
    const client = browserMod.createBrowserClient()
    const { data, error } = await client.auth.getSession()

    expect(error).toBeNull()
    expect(data.session?.refresh_token).toBe('newer-host')
    expect(fetchMock).not.toHaveBeenCalled()

    const remaining = jar.snapshot().filter((c) => c.name === STORAGE_KEY)
    expect(remaining).toHaveLength(1)
    expect(remaining[0]?.hostOnly).toBe(false)
    expect(remaining[0]?.domain).toBe('tacticusanalytics.com')
  })

  it('keeps a single host-only session signed in and migrates it cleanly to .tacticusanalytics.com on refresh', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const hostOnlyExpired = encodeSessionCookie('host-only-token', nowSec - 60)
    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)

    jar.set(`${STORAGE_KEY}=${hostOnlyExpired}; Path=/; SameSite=Lax; Secure`)
    expect(jar.snapshot()).toHaveLength(1)
    expect(jar.snapshot()[0]?.hostOnly).toBe(true)

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.includes('/auth/v1/token')) {
          return new Response(
            JSON.stringify({
              access_token: rotatedJwt,
              token_type: 'bearer',
              expires_in: 3600,
              expires_at: rotatedExp,
              refresh_token: 'migrated-domain-token',
              user: {
                id: 'user-synthetic-1',
                aud: 'authenticated',
                role: 'authenticated',
                email: 'synthetic@example.com'
              }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response('{}', { status: 200 })
      })
    )

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )
    const client = browserMod.createBrowserClient()
    const { data, error } = await client.auth.getSession()

    expect(error).toBeNull()
    expect(data.session?.refresh_token).toBe('migrated-domain-token')

    const remaining = jar.snapshot().filter((c) => c.name === STORAGE_KEY)
    expect(remaining).toHaveLength(1)
    expect(remaining[0]?.hostOnly).toBe(false)
    expect(remaining[0]?.domain).toBe('tacticusanalytics.com')
  })

  it('resolves mixed chunked and unchunked duplicates in favor of the fresher session and clears obsolete chunks', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const staleUnchunked = encodeSessionCookie('stale-unchunked', nowSec - 7200)
    const largeFresh = encodeSessionCookie(
      'fresh-chunked',
      nowSec + 1800,
      'x'.repeat(3500)
    )
    const freshChunks = createChunks(STORAGE_KEY, largeFresh)
    expect(freshChunks.length).toBeGreaterThan(1)

    jar.set(`${STORAGE_KEY}=${staleUnchunked}; Path=/; SameSite=Lax; Secure`)
    for (const chunk of freshChunks) {
      jar.set(
        `${chunk.name}=${chunk.value}; Domain=.tacticusanalytics.com; Path=/; Max-Age=3600; SameSite=Lax; Secure`
      )
    }

    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: 'unexpected_refresh' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        })
    )
    vi.stubGlobal('fetch', fetchMock)

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )
    const client = browserMod.createBrowserClient()
    const { data, error } = await client.auth.getSession()

    expect(error).toBeNull()
    expect(data.session?.refresh_token).toBe('fresh-chunked')
    expect(fetchMock).not.toHaveBeenCalled()

    const remaining = jar.snapshot()
    expect(remaining.some((c) => c.hostOnly)).toBe(false)
    expect(remaining.some((c) => c.name === STORAGE_KEY)).toBe(false)
    expect(remaining.map((c) => c.name)).toEqual(
      freshChunks.map((chunk) => chunk.name)
    )
  })

  it('clears both host-only and .tacticusanalytics.com cookies on signOut', async () => {
    const jar = new DualScopeCookieJar('https://tacticusanalytics.com/home')
    cleanups.push(installDualScopeDocumentCookie(jar))
    cleanups.push(stubWindowLocation('https://tacticusanalytics.com/home'))

    const nowSec = Math.floor(Date.now() / 1000)
    const staleHostCookie = encodeSessionCookie('stale-host', nowSec - 7200)
    const freshDomainCookie = encodeSessionCookie('fresh-domain', nowSec + 1800)

    jar.set(`${STORAGE_KEY}=${staleHostCookie}; Path=/; SameSite=Lax; Secure`)
    jar.set(
      `${STORAGE_KEY}=${freshDomainCookie}; Domain=.tacticusanalytics.com; Path=/; Max-Age=3600; SameSite=Lax; Secure`
    )

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(null, {
            status: 204
          })
      )
    )

    const browserMod =
      await vi.importActual<typeof import('@/app/lib/auth/browser')>(
        '@/app/lib/auth/browser'
      )
    const client = browserMod.createBrowserClient()
    const { error } = await client.auth.signOut()

    expect(error).toBeNull()
    expect(jar.snapshot().filter((c) => c.name === STORAGE_KEY)).toEqual([])
  })
})
