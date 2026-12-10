// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(() => ({ auth: { getUser: vi.fn() } })),
  getCurrentUserWithAssurance: vi.fn(),
  checkSessionAssurance: vi.fn(),
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() }
}))

vi.mock('@supabase/ssr', () => ({
  createServerClient: mocks.createServerClient
}))
vi.mock('@/app/lib/auth', () => ({
  getCurrentUserWithAssurance: mocks.getCurrentUserWithAssurance,
  checkSessionAssurance: mocks.checkSessionAssurance
}))
vi.mock('@tacticus/app-core/logger', () => ({
  legacyConsoleLogger: mocks.logger
}))

const ORIGIN = 'https://tacticusanalytics.com'
const member = { id: 'user-1', role: 'member', profile: { guild_code: 'G1' } }

const signedIn = (aal: 'aal1' | 'aal2' | null) => ({
  user: member,
  mfaRequired: false,
  aal
})
const owesCode = { user: null, mfaRequired: true, aal: 'aal1' as const }

async function load() {
  const { authConfig } = await import('@/app/lib/auth/config')
  const { default: proxy, __internal } = await import('@/proxy')
  const request = (path: string, token = 'token-a') => {
    const req = new NextRequest(`${ORIGIN}${path}`)
    req.cookies.set(authConfig.session.storageKey, token)
    return req
  }
  return { proxy, __internal, request }
}

describe('proxy two-factor enforcement', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://api.tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key')
    vi.stubEnv('SUPABASE_URL', 'http://supabase-kong:8000')
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'hosted')
    mocks.checkSessionAssurance.mockResolvedValue({
      authenticated: true,
      mfaRequired: false
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('sends an aal1 session with a verified factor to the challenge, keeping the destination', async () => {
    mocks.getCurrentUserWithAssurance.mockResolvedValue(owesCode)
    const { proxy, request } = await load()

    const response = await proxy(request('/wars/lineups?season=2'))

    expect(response.status).toBe(307)
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.pathname).toBe('/auth/mfa')
    expect(location.searchParams.get('redirectTo')).toBe(
      '/wars/lineups?season=2'
    )
  })

  it.each([
    '/home',
    '/dashboard',
    '/profile',
    '/guild-management',
    '/token-usage'
  ])(
    'refuses %s without the code step instead of rendering it',
    async (path) => {
      mocks.getCurrentUserWithAssurance.mockResolvedValue(owesCode)
      const { proxy, request } = await load()

      const response = await proxy(request(path))

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/auth/mfa')
    }
  )

  it('lets an aal2 session reach the page', async () => {
    mocks.getCurrentUserWithAssurance.mockResolvedValue(signedIn('aal2'))
    const { proxy, request } = await load()

    const response = await proxy(request('/wars'))

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('does not change anything for an account without a factor', async () => {
    mocks.getCurrentUserWithAssurance.mockResolvedValue(signedIn(null))
    const { proxy, request } = await load()

    const response = await proxy(request('/wars'))

    expect(response.status).toBe(200)
  })

  it('keeps the challenge page itself reachable, so the redirect cannot loop', async () => {
    mocks.getCurrentUserWithAssurance.mockResolvedValue(owesCode)
    const { proxy, request } = await load()

    const response = await proxy(request('/auth/mfa?redirectTo=%2Fwars'))

    expect(response.status).toBe(200)
    expect(mocks.getCurrentUserWithAssurance).not.toHaveBeenCalled()
  })

  it('sends a pending-challenge session off /onboarding to the challenge', async () => {
    mocks.getCurrentUserWithAssurance.mockResolvedValue(owesCode)
    const { proxy, request } = await load()

    const response = await proxy(request('/onboarding'))

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain('/auth/mfa')
  })

  it('leaves API routes to their own server-side guard', async () => {
    const { proxy, request } = await load()

    const response = await proxy(request('/api/player/roster'))

    expect(response.status).toBe(200)
    expect(mocks.getCurrentUserWithAssurance).not.toHaveBeenCalled()
  })

  describe('cached decisions', () => {
    it('reuses a cached aal2 decision for the full role-cache lifetime without asking again', async () => {
      mocks.getCurrentUserWithAssurance.mockResolvedValue(signedIn('aal2'))
      const { proxy, request } = await load()

      await proxy(request('/wars'))
      vi.setSystemTime(Date.now() + 4 * 60 * 1000)
      const response = await proxy(request('/wars'))

      expect(response.status).toBe(200)
      expect(mocks.getCurrentUserWithAssurance).toHaveBeenCalledTimes(1)
      expect(mocks.checkSessionAssurance).not.toHaveBeenCalled()
    })

    it('does not let a cached aal1 "signed in" outlive turning two-factor on elsewhere', async () => {
      mocks.getCurrentUserWithAssurance.mockResolvedValue(signedIn(null))
      const { proxy, request } = await load()

      expect((await proxy(request('/wars'))).status).toBe(200)

      // Inside the recheck window the cached decision stands.
      vi.setSystemTime(Date.now() + 30 * 1000)
      expect((await proxy(request('/wars'))).status).toBe(200)
      expect(mocks.checkSessionAssurance).not.toHaveBeenCalled()

      // The account enrols in another session; the next check must notice.
      mocks.checkSessionAssurance.mockResolvedValue({
        authenticated: true,
        mfaRequired: true
      })
      mocks.getCurrentUserWithAssurance.mockResolvedValue(owesCode)
      vi.setSystemTime(Date.now() + 61 * 1000)
      const response = await proxy(request('/wars'))

      expect(mocks.checkSessionAssurance).toHaveBeenCalledTimes(1)
      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/auth/mfa')
    })

    it('keeps a still-valid aal1 decision after a cheap recheck, without reloading the profile', async () => {
      mocks.getCurrentUserWithAssurance.mockResolvedValue(signedIn(null))
      const { proxy, request } = await load()

      await proxy(request('/wars'))
      vi.setSystemTime(Date.now() + 90 * 1000)
      const response = await proxy(request('/wars'))

      expect(response.status).toBe(200)
      expect(mocks.checkSessionAssurance).toHaveBeenCalledTimes(1)
      expect(mocks.getCurrentUserWithAssurance).toHaveBeenCalledTimes(1)
    })

    it('does not trust a cached challenge: a passed code is picked up by the recheck or the new token', async () => {
      mocks.getCurrentUserWithAssurance.mockResolvedValueOnce(owesCode)
      const { proxy, request } = await load()

      expect((await proxy(request('/wars', 'aal1-token'))).status).toBe(307)

      // The verified session arrives with new cookies, so it has its own cache key.
      mocks.getCurrentUserWithAssurance.mockResolvedValueOnce(signedIn('aal2'))
      const response = await proxy(request('/wars', 'aal2-token'))

      expect(response.status).toBe(200)
    })

    it('drops the cached decision when the session is gone at recheck', async () => {
      mocks.getCurrentUserWithAssurance.mockResolvedValueOnce(signedIn(null))
      const { proxy, request } = await load()

      await proxy(request('/wars'))
      mocks.checkSessionAssurance.mockResolvedValue({
        authenticated: false,
        mfaRequired: false
      })
      mocks.getCurrentUserWithAssurance.mockResolvedValueOnce({
        user: null,
        mfaRequired: false,
        aal: null
      })
      vi.setSystemTime(Date.now() + 61 * 1000)
      const response = await proxy(request('/wars'))

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/auth/login')
    })
  })

  it('keeps the local desktop workspace off the hosted challenge page', async () => {
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'desktop')
    vi.stubEnv('DESKTOP_TRANSPORT_KEY', 'a'.repeat(64))
    const { default: proxy } = await import('@/proxy')

    const response = await proxy(
      new NextRequest('http://127.0.0.1:3000/auth/mfa', {
        headers: { 'x-desktop-transport': 'a'.repeat(64) }
      })
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain('/desktop/setup')
  })
})
