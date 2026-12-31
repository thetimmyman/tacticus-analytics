import { afterEach, describe, expect, it, vi } from 'vitest'
import { createChunks, stringToBase64URL } from '@supabase/ssr'
import {
  hardenSessionCookieOptions,
  isLoopbackOrigin,
  isSessionCookieName,
  parseCookieEntries,
  reconcileSessionCookies,
  resolveSessionCookieDomainFromUrl,
  serializeSessionCookie
} from '@/app/lib/auth/session-cookies'

// Supabase SSR needs browser-readable cookies, so only SameSite/Secure may be forced.
describe('hardenSessionCookieOptions', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('forces secure and lax in production on a real host without changing httpOnly', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const hardened = hardenSessionCookieOptions(
      { path: '/', httpOnly: false, maxAge: 3600 },
      'tacticusanalytics.com'
    )

    expect(hardened).toEqual({
      path: '/',
      httpOnly: false,
      maxAge: 3600,
      sameSite: 'lax',
      secure: true
    })
  })

  it('overrides an explicit insecure value from the SDK', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const hardened = hardenSessionCookieOptions(
      { httpOnly: false, sameSite: 'none', secure: false },
      'https://tacticusanalytics.com'
    )

    expect(hardened.sameSite).toBe('lax')
    expect(hardened.secure).toBe(true)
  })

  it('keeps secure off on loopback even in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(
      hardenSessionCookieOptions({ httpOnly: false }, 'localhost').secure
    ).toBe(false)
    expect(
      hardenSessionCookieOptions({ httpOnly: false }, 'http://127.0.0.1:3000')
        .secure
    ).toBe(false)
  })

  it('keeps secure off outside production', () => {
    vi.stubEnv('NODE_ENV', 'development')
    expect(
      hardenSessionCookieOptions({ httpOnly: false }, 'tacticusanalytics.com')
        .secure
    ).toBe(false)
  })

  it('never downgrades an explicit secure flag outside production', () => {
    vi.stubEnv('NODE_ENV', 'test')
    expect(
      hardenSessionCookieOptions({ secure: true }, 'localhost').secure
    ).toBe(true)
  })

  it('treats a missing host as non-loopback only outside production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(hardenSessionCookieOptions({ httpOnly: false }, '').secure).toBe(
      true
    )
  })
})

describe('isLoopbackOrigin', () => {
  it.each([
    ['localhost', true],
    ['localhost:3000', true],
    ['http://localhost:3000', true],
    ['http://127.0.0.1:3000', true],
    ['https://[::1]:3000', true],
    ['https://app.localhost', true],
    ['https://tacticusanalytics.com', false],
    ['https://localhost.evil.com', false],
    ['not a url', false],
    ['', false]
  ])('classifies %s as loopback=%s', (value, expected) => {
    expect(isLoopbackOrigin(value)).toBe(expected)
  })
})

function encodeSyntheticSession(
  refreshToken: string,
  expiresAt: number,
  extra = ''
): string {
  const header = stringToBase64URL(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = stringToBase64URL(
    JSON.stringify({ sub: 'user-1', exp: expiresAt })
  )
  return (
    'base64-' +
    stringToBase64URL(
      JSON.stringify({
        access_token: `${header}.${payload}.sig`,
        refresh_token: refreshToken,
        expires_at: expiresAt,
        ...(extra ? { extra } : {})
      })
    )
  )
}

describe('session cookie parsing and reconciliation', () => {
  const key = 'tacticus-auth-token'

  it('matches only canonical session cookies and numeric chunks, never PKCE verifiers or zero-padded suffixes', () => {
    expect(isSessionCookieName(key, key)).toBe(true)
    expect(isSessionCookieName(`${key}.0`, key)).toBe(true)
    expect(isSessionCookieName(`${key}.12`, key)).toBe(true)
    expect(isSessionCookieName(`${key}.00`, key)).toBe(false)
    expect(isSessionCookieName(`${key}.01`, key)).toBe(false)
    expect(isSessionCookieName(`${key}-code-verifier`, key)).toBe(false)
    expect(isSessionCookieName(`${key}-flow-abcdef12-code-verifier`, key)).toBe(
      false
    )
    expect(isSessionCookieName(`${key}.abc`, key)).toBe(false)
    expect(isSessionCookieName('other-cookie', key)).toBe(false)
  })

  it('preserves duplicate cookie entries and handles malformed percent escapes safely', () => {
    const entries = parseCookieEntries(
      `${key}=first; theme="dark"; ${key}=second=with=eq; broken=%E0%A4%A`
    )
    expect(entries).toEqual([
      { name: key, value: 'first' },
      { name: 'theme', value: 'dark' },
      { name: key, value: 'second=with=eq' },
      { name: 'broken', value: '%E0%A4%A' }
    ])
  })

  it('picks the fresher session across duplicate chunked pairs regardless of order', () => {
    const staleChunks = createChunks(
      key,
      encodeSyntheticSession('stale-chunked', 1_700_000_000, 'a'.repeat(3500))
    )
    const freshChunks = createChunks(
      key,
      encodeSyntheticSession('fresh-chunked', 1_700_050_000, 'b'.repeat(3500))
    )
    expect(staleChunks.length).toBeGreaterThan(1)
    expect(freshChunks.length).toBeGreaterThan(1)

    const resultA = reconcileSessionCookies(
      [...staleChunks, ...freshChunks],
      key
    )
    expect(resultA.hasDuplicates).toBe(true)
    expect(resultA.needsCleanup).toBe(true)
    expect(resultA.expiresAt).toBe(1_700_050_000)
    expect(resultA.winningSessionCookies).toEqual(freshChunks)

    const resultB = reconcileSessionCookies(
      [...freshChunks, ...staleChunks],
      key
    )
    expect(resultB.expiresAt).toBe(1_700_050_000)
    expect(resultB.winningSessionCookies).toEqual(freshChunks)
  })

  it('recovers the valid session when a corrupted duplicate shares the cookie name', () => {
    const valid = encodeSyntheticSession('valid-token', 1_700_050_000)
    const result = reconcileSessionCookies(
      [
        { name: key, value: 'base64-%C3%28' },
        { name: key, value: valid },
        { name: 'theme', value: 'dark' }
      ],
      key
    )
    expect(result.hasDuplicates).toBe(true)
    expect(result.needsCleanup).toBe(true)
    expect(result.winningSessionCookies).toEqual([{ name: key, value: valid }])
    expect(result.entries).toEqual([
      { name: 'theme', value: 'dark' },
      { name: key, value: valid }
    ])
  })

  it('resolves cookie domain from URLs and host strings consistently', () => {
    expect(
      resolveSessionCookieDomainFromUrl('https://tacticusanalytics.com/home')
    ).toBe('.tacticusanalytics.com')
    expect(resolveSessionCookieDomainFromUrl('www.tacticusanalytics.com')).toBe(
      '.tacticusanalytics.com'
    )
    expect(
      resolveSessionCookieDomainFromUrl('http://localhost:3000')
    ).toBeUndefined()
    expect(
      resolveSessionCookieDomainFromUrl('https://preview.example.org')
    ).toBeUndefined()
    expect(resolveSessionCookieDomainFromUrl('')).toBeUndefined()
  })

  it('ignores zero-padded .00 suffixes and bounds large adversarial chunk headers', () => {
    const valid = encodeSyntheticSession('real-zero', 1_700_000_000)
    const decoyZeroPadded = encodeSyntheticSession('decoy-00', 1_700_099_999)
    const zeroPaddedResult = reconcileSessionCookies(
      [
        { name: `${key}.0`, value: valid },
        { name: `${key}.00`, value: decoyZeroPadded }
      ],
      key
    )
    expect(zeroPaddedResult.hasDuplicates).toBe(false)
    expect(zeroPaddedResult.expiresAt).toBe(1_700_000_000)
    expect(zeroPaddedResult.entries).toEqual([
      { name: `${key}.0`, value: valid },
      { name: `${key}.00`, value: decoyZeroPadded }
    ])

    const manyChunks = Array.from({ length: 50 }, (_, idx) => ({
      name: `${key}.${idx}`,
      value: `chunk-${idx}`
    }))
    const bounded = reconcileSessionCookies(manyChunks, key)
    expect(bounded.expiresAt).toBeNull()
    expect(bounded.entries).toHaveLength(50)
  })

  it('serializes Set-Cookie headers with Domain, Path, Max-Age, Secure, and SameSite', () => {
    const header = serializeSessionCookie(key, 'val', {
      path: '/',
      domain: '.tacticusanalytics.com',
      maxAge: 3600,
      secure: true,
      sameSite: 'lax'
    })
    expect(header).toBe(
      `${key}=val; Max-Age=3600; Domain=.tacticusanalytics.com; Path=/; Secure; SameSite=Lax`
    )
  })
})
