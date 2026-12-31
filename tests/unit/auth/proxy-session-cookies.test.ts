// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { createChunks, stringToBase64URL } from '@supabase/ssr'
import { authConfig } from '@/app/lib/auth/config'
import {
  decodeSessionCookiePayload,
  parseCookieEntries
} from '@/app/lib/auth/session-cookies'

const STORAGE_KEY = authConfig.session.storageKey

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

describe('proxy deduplicates session cookies, forwards refreshed tokens, and preserves cookies across redirects', () => {
  const HOSTED_ENV = {
    NEXT_PUBLIC_SUPABASE_URL: 'https://api.tacticusanalytics.com',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-test-key',
    SUPABASE_URL: 'http://supabase-kong:8000',
    NEXT_PUBLIC_RUNTIME_PROFILE: 'hosted',
    NODE_ENV: 'production'
  }

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    for (const [key, value] of Object.entries(HOSTED_ENV)) {
      vi.stubEnv(key, value)
    }
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('picks the fresher cookie from duplicate Cookie header entries, forwards refreshed cookies to downstream Server Components, and expires the host-only copy', async () => {
    const nowSec = Math.floor(Date.now() / 1000)
    const staleHostCookie = encodeSessionCookie('stale-6h-old', nowSec - 21_600)
    const freshDomainCookie = encodeSessionCookie('fresh-current', nowSec - 60)
    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)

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
              refresh_token: 'rotated-by-proxy',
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
        if (url.includes('/auth/v1/user')) {
          return new Response(
            JSON.stringify({
              id: 'user-synthetic-1',
              aud: 'authenticated',
              role: 'authenticated',
              email: 'synthetic@example.com',
              factors: []
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response('{}', { status: 200 })
      })
    )

    vi.doMock('@/app/lib/auth', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/app/lib/auth')>()
      return {
        ...actual,
        getCurrentUserWithAssurance: async (client: {
          auth: {
            getUser: () => Promise<{ data: { user: { id: string } | null } }>
          }
        }) => {
          const { data } = await client.auth.getUser()
          return {
            user: data.user
              ? {
                  id: data.user.id,
                  email: 'synthetic@example.com',
                  role: 'member',
                  displayName: 'Commander',
                  guildCode: 'GUILD1',
                  timezone: 'UTC',
                  avatarUrl: null,
                  profile: { guild_code: 'GUILD1', role: 'member' },
                  membershipStatus: 'active'
                }
              : null,
            mfaRequired: false,
            aal: null,
            unavailable: false
          }
        }
      }
    })

    const { default: proxy } = await import('@/proxy')

    // Put the stale host-only cookie LAST so NextRequest's native Map picks it.
    const request = new NextRequest('https://tacticusanalytics.com/home', {
      headers: {
        cookie: `${STORAGE_KEY}=${freshDomainCookie}; ${STORAGE_KEY}=${staleHostCookie}`
      }
    })

    const response = await proxy(request)
    expect(response.status).toBe(200)
    expect(sentRefreshTokens).toEqual(['fresh-current'])

    // Downstream Server Components read x-middleware-request-cookie; it must carry
    // the rotated session rather than the pre-refresh token.
    const forwardedCookie =
      response.headers.get('x-middleware-request-cookie') ?? ''
    expect(forwardedCookie).toContain(`${STORAGE_KEY}=`)
    expect(forwardedCookie).not.toContain(freshDomainCookie)
    expect(forwardedCookie).not.toContain(staleHostCookie)

    // Response must emit both a host-only Max-Age=0 clear AND the domain-scoped rotated cookie.
    const setCookies = response.headers.getSetCookie()
    const hostOnlyClearIdx = setCookies.findIndex(
      (header) =>
        header.startsWith(`${STORAGE_KEY}=;`) &&
        /max-age=0/i.test(header) &&
        !/domain=/i.test(header)
    )
    const domainWriteIdx = setCookies.findIndex(
      (header) =>
        header.startsWith(`${STORAGE_KEY}=base64-`) &&
        /domain=\.tacticusanalytics\.com/i.test(header)
    )
    expect(hostOnlyClearIdx).toBeGreaterThanOrEqual(0)
    expect(domainWriteIdx).toBeGreaterThan(hostOnlyClearIdx)
  })

  it('preserves refreshed Set-Cookie headers when proxy redirects after refreshing a session', async () => {
    const nowSec = Math.floor(Date.now() / 1000)
    const expiredCookie = encodeSessionCookie(
      'refresh-before-redirect',
      nowSec - 60
    )
    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)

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
              refresh_token: 'rotated-before-redirect',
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
        return new Response(
          JSON.stringify({
            id: 'user-synthetic-1',
            aud: 'authenticated',
            role: 'authenticated',
            email: 'synthetic@example.com',
            factors: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      })
    )

    vi.doMock('@/app/lib/auth', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/app/lib/auth')>()
      return {
        ...actual,
        getCurrentUserWithAssurance: async (client: {
          auth: {
            getUser: () => Promise<{ data: { user: { id: string } | null } }>
          }
        }) => {
          const { data } = await client.auth.getUser()
          return {
            user: data.user
              ? {
                  id: data.user.id,
                  email: 'synthetic@example.com',
                  role: 'onboarding',
                  displayName: 'New Commander',
                  guildCode: null,
                  timezone: 'UTC',
                  avatarUrl: null,
                  profile: null,
                  membershipStatus: 'none'
                }
              : null,
            mfaRequired: false,
            aal: null,
            unavailable: false
          }
        }
      }
    })

    const { default: proxy } = await import('@/proxy')

    const response = await proxy(
      new NextRequest('https://tacticusanalytics.com/home', {
        headers: { cookie: `${STORAGE_KEY}=${expiredCookie}` }
      })
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain('/onboarding')
    const setCookies = response.headers.getSetCookie()
    expect(
      setCookies.some(
        (header) =>
          header.startsWith(`${STORAGE_KEY}=base64-`) &&
          /domain=\.tacticusanalytics\.com/i.test(header)
      )
    ).toBe(true)
    expect(response.headers.get('cache-control')).toContain('no-store')
  })

  it('bypasses sessionCache and refreshes proactively before an access token enters the 90s Server Component expiry margin', async () => {
    vi.useFakeTimers()
    try {
      const baseNowMs = new Date('2026-12-29T12:00:00Z').getTime()
      vi.setSystemTime(baseNowMs)
      const baseNowSec = Math.floor(baseNowMs / 1000)

      const expiringCookie = encodeSessionCookie(
        'refresh-near-expiry',
        baseNowSec + 180
      )
      const rotatedExp = baseNowSec + 3700
      const rotatedJwt = makeFakeJwt(rotatedExp)

      let refreshCalls = 0
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL) => {
          const url = typeof input === 'string' ? input : input.toString()
          if (url.includes('/auth/v1/token')) {
            refreshCalls += 1
            return new Response(
              JSON.stringify({
                access_token: rotatedJwt,
                token_type: 'bearer',
                expires_in: 3600,
                expires_at: rotatedExp,
                refresh_token: 'rotated-proactively',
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
          return new Response(
            JSON.stringify({
              id: 'user-synthetic-1',
              aud: 'authenticated',
              role: 'authenticated',
              email: 'synthetic@example.com',
              factors: []
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        })
      )

      vi.doMock('@/app/lib/auth', async (importOriginal) => {
        const actual = await importOriginal<typeof import('@/app/lib/auth')>()
        return {
          ...actual,
          getCurrentUserWithAssurance: async (client: {
            auth: {
              getUser: () => Promise<{ data: { user: { id: string } | null } }>
            }
          }) => {
            const { data } = await client.auth.getUser()
            return {
              user: data.user
                ? {
                    id: data.user.id,
                    email: 'synthetic@example.com',
                    role: 'member',
                    displayName: 'Commander',
                    guildCode: 'GUILD1',
                    timezone: 'UTC',
                    avatarUrl: null,
                    profile: { guild_code: 'GUILD1', role: 'member' },
                    membershipStatus: 'active'
                  }
                : null,
              mfaRequired: false,
              aal: null,
              unavailable: false
            }
          }
        }
      })

      const { default: proxy } = await import('@/proxy')

      const first = await proxy(
        new NextRequest('https://tacticusanalytics.com/home', {
          headers: { cookie: `${STORAGE_KEY}=${expiringCookie}` }
        })
      )
      expect(first.status).toBe(200)
      expect(refreshCalls).toBe(0)

      vi.setSystemTime(baseNowMs + 70_000)

      const second = await proxy(
        new NextRequest('https://tacticusanalytics.com/roster', {
          headers: { cookie: `${STORAGE_KEY}=${expiringCookie}` }
        })
      )
      expect(second.status).toBe(200)
      expect(refreshCalls).toBe(1)
      expect(
        second.headers
          .getSetCookie()
          .some((header) => header.startsWith(`${STORAGE_KEY}=base64-`))
      ).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('heals duplicate cookies on response even when the fresher session is still valid and needs no refresh', async () => {
    const nowSec = Math.floor(Date.now() / 1000)
    const staleHostCookie = encodeSessionCookie('stale-6h-old', nowSec - 21_600)
    const validDomainCookie = encodeSessionCookie('valid-now', nowSec + 1800)

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'user-synthetic-1',
              aud: 'authenticated',
              role: 'authenticated',
              email: 'synthetic@example.com',
              factors: []
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      )
    )

    vi.doMock('@/app/lib/auth', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/app/lib/auth')>()
      return {
        ...actual,
        getCurrentUserWithAssurance: async (client: {
          auth: {
            getUser: () => Promise<{ data: { user: { id: string } | null } }>
          }
        }) => {
          const { data } = await client.auth.getUser()
          return {
            user: data.user
              ? {
                  id: data.user.id,
                  email: 'synthetic@example.com',
                  role: 'member',
                  displayName: 'Commander',
                  guildCode: 'GUILD1',
                  timezone: 'UTC',
                  avatarUrl: null,
                  profile: { guild_code: 'GUILD1', role: 'member' },
                  membershipStatus: 'active'
                }
              : null,
            mfaRequired: false,
            aal: null,
            unavailable: false
          }
        }
      }
    })

    const { default: proxy } = await import('@/proxy')

    const response = await proxy(
      new NextRequest('https://tacticusanalytics.com/home', {
        headers: {
          cookie: `${STORAGE_KEY}=${validDomainCookie}; ${STORAGE_KEY}=${staleHostCookie}`
        }
      })
    )
    expect(response.status).toBe(200)

    const setCookies = response.headers.getSetCookie()
    const hostOnlyClearIdx = setCookies.findIndex(
      (header) =>
        header.startsWith(`${STORAGE_KEY}=;`) &&
        /max-age=0/i.test(header) &&
        !/domain=/i.test(header)
    )
    const domainWriteIdx = setCookies.findIndex(
      (header) =>
        header.startsWith(`${STORAGE_KEY}=${validDomainCookie}`) &&
        /domain=\.tacticusanalytics\.com/i.test(header)
    )
    expect(hostOnlyClearIdx).toBeGreaterThanOrEqual(0)
    expect(domainWriteIdx).toBeGreaterThan(hostOnlyClearIdx)
    expect(response.headers.get('cache-control')).toContain('no-store')

    const forwardedCookie =
      response.headers.get('x-middleware-request-cookie') ?? ''
    expect(forwardedCookie).toContain(`${STORAGE_KEY}=${validDomainCookie}`)
    expect(forwardedCookie).not.toContain(staleHostCookie)
  })

  it('preserves unchanged chunks on delta chunked refresh in both forwarded request cookies and domain Set-Cookie headers', async () => {
    const nowSec = Math.floor(Date.now() / 1000)
    const padding = 'p'.repeat(3500)
    const oldLarge = encodeSessionCookie('chunked-old', nowSec - 60, padding)
    const oldChunks = createChunks(STORAGE_KEY, oldLarge)
    expect(oldChunks.length).toBeGreaterThan(1)

    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)
    const expectedNewLarge = encodeSessionCookie(
      'chunked-new',
      rotatedExp,
      padding
    )
    const expectedNewChunks = createChunks(STORAGE_KEY, expectedNewLarge)
    // Confirm the tail chunk is byte-for-byte unchanged so @supabase/ssr emits a delta.
    expect(expectedNewChunks[1]?.value).toBe(oldChunks[1]?.value)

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
              refresh_token: 'chunked-new',
              user: {
                id: 'user-synthetic-1',
                aud: 'authenticated',
                role: 'authenticated',
                email: 'synthetic@example.com',
                app_metadata: { provider: 'email' },
                user_metadata: { padding }
              }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response(
          JSON.stringify({
            id: 'user-synthetic-1',
            aud: 'authenticated',
            role: 'authenticated',
            email: 'synthetic@example.com',
            factors: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      })
    )

    vi.doMock('@/app/lib/auth', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/app/lib/auth')>()
      return {
        ...actual,
        getCurrentUserWithAssurance: async (client: {
          auth: {
            getUser: () => Promise<{ data: { user: { id: string } | null } }>
          }
        }) => {
          const { data } = await client.auth.getUser()
          return {
            user: data.user
              ? {
                  id: data.user.id,
                  email: 'synthetic@example.com',
                  role: 'member',
                  displayName: 'Commander',
                  guildCode: 'GUILD1',
                  timezone: 'UTC',
                  avatarUrl: null,
                  profile: { guild_code: 'GUILD1', role: 'member' },
                  membershipStatus: 'active'
                }
              : null,
            mfaRequired: false,
            aal: null,
            unavailable: false
          }
        }
      }
    })

    const { default: proxy } = await import('@/proxy')

    const response = await proxy(
      new NextRequest('https://tacticusanalytics.com/home', {
        headers: {
          cookie: oldChunks.map((c) => `${c.name}=${c.value}`).join('; ')
        }
      })
    )
    expect(response.status).toBe(200)

    // Forwarded request cookies to Server Components must contain BOTH .0 and .1
    // and decode back into the complete rotated session.
    const forwardedEntries = parseCookieEntries(
      response.headers.get('x-middleware-request-cookie')
    )
    const forwarded0 = forwardedEntries.find(
      (c) => c.name === `${STORAGE_KEY}.0`
    )?.value
    const forwarded1 = forwardedEntries.find(
      (c) => c.name === `${STORAGE_KEY}.1`
    )?.value
    expect(forwarded0).toBeTruthy()
    expect(forwarded1).toBeTruthy()
    const decodedForwarded = decodeSessionCookiePayload(
      `${forwarded0}${forwarded1}`
    )
    expect(decodedForwarded?.refreshToken).toBe('chunked-new')

    // Set-Cookie must clear host-only .0 and .1 FIRST and write domain .0 AND .1 AFTER.
    const setCookies = response.headers.getSetCookie()
    const hostClear0 = setCookies.findIndex(
      (h) =>
        h.startsWith(`${STORAGE_KEY}.0=;`) &&
        /max-age=0/i.test(h) &&
        !/domain=/i.test(h)
    )
    const hostClear1 = setCookies.findIndex(
      (h) =>
        h.startsWith(`${STORAGE_KEY}.1=;`) &&
        /max-age=0/i.test(h) &&
        !/domain=/i.test(h)
    )
    const domainWrite0 = setCookies.findIndex(
      (h) =>
        h.startsWith(`${STORAGE_KEY}.0=`) &&
        !/max-age=0/i.test(h) &&
        /domain=\.tacticusanalytics\.com/i.test(h)
    )
    const domainWrite1 = setCookies.findIndex(
      (h) =>
        h.startsWith(`${STORAGE_KEY}.1=`) &&
        !/max-age=0/i.test(h) &&
        /domain=\.tacticusanalytics\.com/i.test(h)
    )
    expect(hostClear0).toBeGreaterThanOrEqual(0)
    expect(hostClear1).toBeGreaterThanOrEqual(0)
    expect(domainWrite0).toBeGreaterThan(hostClear0)
    expect(domainWrite1).toBeGreaterThan(hostClear1)
  })

  it('clears obsolete mixed unchunked/chunked cookies on the parent domain when refresh occurs', async () => {
    const nowSec = Math.floor(Date.now() / 1000)
    const padding = 'm'.repeat(3500)
    const staleUnchunked = encodeSessionCookie('stale-unchunked', nowSec - 7200)
    const freshChunked = encodeSessionCookie(
      'fresh-chunked-expiring',
      nowSec - 60,
      padding
    )
    const freshChunks = createChunks(STORAGE_KEY, freshChunked)
    const rotatedExp = nowSec + 3600
    const rotatedJwt = makeFakeJwt(rotatedExp)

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
              refresh_token: 'rotated-chunked',
              user: {
                id: 'user-synthetic-1',
                aud: 'authenticated',
                role: 'authenticated',
                email: 'synthetic@example.com',
                app_metadata: { provider: 'email' },
                user_metadata: { padding }
              }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response(
          JSON.stringify({
            id: 'user-synthetic-1',
            aud: 'authenticated',
            role: 'authenticated',
            email: 'synthetic@example.com',
            factors: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      })
    )

    vi.doMock('@/app/lib/auth', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/app/lib/auth')>()
      return {
        ...actual,
        getCurrentUserWithAssurance: async (client: {
          auth: {
            getUser: () => Promise<{ data: { user: { id: string } | null } }>
          }
        }) => {
          const { data } = await client.auth.getUser()
          return {
            user: data.user
              ? {
                  id: data.user.id,
                  email: 'synthetic@example.com',
                  role: 'member',
                  displayName: 'Commander',
                  guildCode: 'GUILD1',
                  timezone: 'UTC',
                  avatarUrl: null,
                  profile: { guild_code: 'GUILD1', role: 'member' },
                  membershipStatus: 'active'
                }
              : null,
            mfaRequired: false,
            aal: null,
            unavailable: false
          }
        }
      }
    })

    const { default: proxy } = await import('@/proxy')

    const response = await proxy(
      new NextRequest('https://tacticusanalytics.com/home', {
        headers: {
          cookie: [
            `${STORAGE_KEY}=${staleUnchunked}`,
            ...freshChunks.map((c) => `${c.name}=${c.value}`)
          ].join('; ')
        }
      })
    )
    expect(response.status).toBe(200)

    const setCookies = response.headers.getSetCookie()
    // Obsolete unchunked cookie must be cleared at BOTH host-only AND parent-domain scopes.
    expect(
      setCookies.some(
        (h) =>
          h.startsWith(`${STORAGE_KEY}=;`) &&
          /max-age=0/i.test(h) &&
          !/domain=/i.test(h)
      )
    ).toBe(true)
    expect(
      setCookies.some(
        (h) =>
          h.startsWith(`${STORAGE_KEY}=;`) &&
          /max-age=0/i.test(h) &&
          /domain=\.tacticusanalytics\.com/i.test(h)
      )
    ).toBe(true)
  })
})

describe('server auth client reconciles duplicate cookies and reflects post-setAll mutations', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SITE_URL', 'https://tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://api.tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-test-key')
    vi.stubEnv('SUPABASE_URL', 'http://supabase-kong:8000')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('reads the fresher session from duplicate Cookie headers and switches to cookieStore after setAll', async () => {
    const nowSec = Math.floor(Date.now() / 1000)
    const staleCookie = encodeSessionCookie('stale-6h-old', nowSec - 21_600)
    const freshCookie = encodeSessionCookie('fresh-current', nowSec + 1800)

    const liveStore = new Map<string, string>([[STORAGE_KEY, staleCookie]])

    vi.doMock('next/headers', () => ({
      cookies: vi.fn(async () => ({
        getAll: () =>
          Array.from(liveStore.entries()).map(([name, value]) => ({
            name,
            value
          })),
        set: vi.fn(
          (name: string, value: string, opts?: { maxAge?: number }) => {
            if (!value || opts?.maxAge === 0) {
              liveStore.delete(name)
            } else {
              liveStore.set(name, value)
            }
          }
        )
      })),
      headers: vi.fn(
        async () =>
          new Headers({
            host: 'tacticusanalytics.com',
            cookie: `${STORAGE_KEY}=${freshCookie}; ${STORAGE_KEY}=${staleCookie}`
          })
      )
    }))

    type CapturedServerConfig = {
      cookieOptions?: { domain?: string }
      cookies: {
        getAll: () => Array<{ name: string; value: string }>
        setAll: (
          cookies: Array<{
            name: string
            value: string
            options?: { maxAge?: number; domain?: string }
          }>
        ) => void
      }
    }
    const capturedConfigs: CapturedServerConfig[] = []

    vi.doMock('@supabase/ssr', () => ({
      createServerClient: vi.fn((_url, _key, config: CapturedServerConfig) => {
        capturedConfigs.push(config)
        return { auth: { getUser: vi.fn(), getSession: vi.fn() } }
      })
    }))

    const { createClient } = await import('@/app/lib/auth/server')
    await createClient()

    const capturedConfig = capturedConfigs[0]
    expect(capturedConfig).toBeDefined()
    expect(capturedConfig?.cookieOptions?.domain).toBe('.tacticusanalytics.com')
    expect(capturedConfig?.cookies.getAll()).toEqual([
      { name: STORAGE_KEY, value: freshCookie }
    ])

    // A partial setAll for an unrelated cookie (such as a PKCE verifier) must keep
    // the reconciled fresher session rather than reverting to cookieStore's stale copy.
    capturedConfig?.cookies.setAll([
      {
        name: `${STORAGE_KEY}-code-verifier`,
        value: 'pkce-verifier-value',
        options: { domain: '.tacticusanalytics.com' }
      }
    ])
    expect(capturedConfig?.cookies.getAll()).toEqual([
      { name: STORAGE_KEY, value: freshCookie },
      { name: `${STORAGE_KEY}-code-verifier`, value: 'pkce-verifier-value' }
    ])

    // After setAll clears the session (e.g. signOut), getAll must see the cleared state.
    capturedConfig?.cookies.setAll([
      {
        name: STORAGE_KEY,
        value: '',
        options: { maxAge: 0, domain: '.tacticusanalytics.com' }
      }
    ])
    expect(capturedConfig?.cookies.getAll()).toEqual([
      { name: `${STORAGE_KEY}-code-verifier`, value: 'pkce-verifier-value' }
    ])
  })
})

describe('createRouteAuthClient emits dual-scope Set-Cookie headers that survive Next.js appendMutableCookies', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.doUnmock('@supabase/ssr')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SITE_URL', 'https://tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://api.tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-test-key')
    vi.stubEnv('SUPABASE_URL', 'http://supabase-kong:8000')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('preserves both host-only clear and .tacticusanalytics.com session cookie on signIn and signOut through Next.js appendMutableCookies', async () => {
    const {
      MutableRequestCookiesAdapter,
      appendMutableCookies
    } = require('next/dist/server/web/spec-extension/adapters/request-cookies')
    const {
      RequestCookies
    } = require('next/dist/compiled/@edge-runtime/cookies')

    const nowSec = Math.floor(Date.now() / 1000)
    const exp = nowSec + 3600
    const jwt = makeFakeJwt(exp)
    const existingCookie = encodeSessionCookie(
      'old-session-token',
      nowSec + 600
    )

    const mutableCookies = MutableRequestCookiesAdapter.wrap(
      new RequestCookies(
        new Headers({ cookie: `${STORAGE_KEY}=${existingCookie}` })
      ),
      () => {}
    )
    vi.doMock('next/headers', () => ({
      cookies: vi.fn(async () => mutableCookies),
      headers: vi.fn(
        async () =>
          new Headers({
            host: 'tacticusanalytics.com',
            cookie: `${STORAGE_KEY}=${existingCookie}`
          })
      )
    }))

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/auth/v1/token')) {
        return new Response(
          JSON.stringify({
            access_token: jwt,
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: exp,
            refresh_token: 'fresh-login-token',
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
      return new Response(null, { status: 204 })
    })
    vi.stubGlobal('fetch', mockFetch)
    vi.doMock('@/app/lib/network/undici-agent', () => ({
      getSharedFetch: () => mockFetch
    }))

    const { createRouteAuthClient } = await import('@/app/lib/auth/server')

    // 1. Login path: signInWithPassword writes domain session + host-only clear without touching mutableCookies.
    const loginReq = new Request(
      'https://tacticusanalytics.com/api/auth/login',
      {
        method: 'POST',
        headers: { cookie: `${STORAGE_KEY}=${existingCookie}` }
      }
    )
    const loginRoute = await createRouteAuthClient(loginReq, { guardMfa: true })
    await loginRoute.client.auth.signInWithPassword({
      email: 'synthetic@example.com',
      password: 'synthetic-password'
    })
    const loginRes = loginRoute.applyCookies(NextResponse.json({ ok: true }))
    const finalizedLoginHeaders = new Headers(loginRes.headers)
    expect(appendMutableCookies(finalizedLoginHeaders, mutableCookies)).toBe(
      false
    )
    const loginSetCookies = finalizedLoginHeaders.getSetCookie()
    const loginHostClearIdx = loginSetCookies.findIndex(
      (h) =>
        h.startsWith(`${STORAGE_KEY}=;`) &&
        /max-age=0/i.test(h) &&
        !/domain=/i.test(h)
    )
    const loginDomainWriteIdx = loginSetCookies.findIndex(
      (h) =>
        h.startsWith(`${STORAGE_KEY}=base64-`) &&
        /domain=\.tacticusanalytics\.com/i.test(h)
    )
    expect(loginHostClearIdx).toBeGreaterThanOrEqual(0)
    expect(loginDomainWriteIdx).toBeGreaterThan(loginHostClearIdx)

    // 2. Sign-out path: signOut clears BOTH host-only AND .tacticusanalytics.com without collapsing.
    const signOutReq = new Request(
      'https://tacticusanalytics.com/api/auth/signout',
      {
        method: 'POST',
        headers: { cookie: `${STORAGE_KEY}=${existingCookie}` }
      }
    )
    const signOutRoute = await createRouteAuthClient(signOutReq, {
      guardMfa: true
    })
    await signOutRoute.client.auth.signOut()
    const signOutRes = signOutRoute.applyCookies(
      NextResponse.redirect('https://tacticusanalytics.com/')
    )
    const finalizedSignOutHeaders = new Headers(signOutRes.headers)
    expect(appendMutableCookies(finalizedSignOutHeaders, mutableCookies)).toBe(
      false
    )
    const signOutSetCookies = finalizedSignOutHeaders.getSetCookie()
    expect(
      signOutSetCookies.some(
        (h) =>
          h.startsWith(`${STORAGE_KEY}=;`) &&
          /max-age=0/i.test(h) &&
          !/domain=/i.test(h)
      )
    ).toBe(true)
    expect(
      signOutSetCookies.some(
        (h) =>
          h.startsWith(`${STORAGE_KEY}=;`) &&
          /max-age=0/i.test(h) &&
          /domain=\.tacticusanalytics\.com/i.test(h)
      )
    ).toBe(true)
  })
})
