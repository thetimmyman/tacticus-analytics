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
const linkedLeader = {
  id: 'user-1',
  role: 'leader',
  profile: { guild_code: 'G1' }
}

async function load() {
  const { authConfig } = await import('@/app/lib/auth/config')
  const { default: proxy } = await import('@/proxy')
  const request = (path: string) => {
    const req = new NextRequest(`${ORIGIN}${path}`)
    req.cookies.set(authConfig.session.storageKey, 'token-a')
    return req
  }
  return { proxy, request }
}

describe('proxy onboarding reach for linked members', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://api.tacticusanalytics.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key')
    vi.stubEnv('SUPABASE_URL', 'http://supabase-kong:8000')
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'hosted')
    mocks.checkSessionAssurance.mockResolvedValue({
      authenticated: true,
      mfaRequired: false,
      unavailable: false
    })
    mocks.getCurrentUserWithAssurance.mockResolvedValue({
      user: linkedLeader,
      mfaRequired: false,
      aal: null,
      unavailable: false
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('lets a linked member open the onboarding dashboard to change guild', async () => {
    const { proxy, request } = await load()

    const response = await proxy(request('/onboarding/dashboard'))

    expect(response.headers.get('location')).toBeNull()
    expect(response.status).toBe(200)
  })

  it('still sends a linked member off the onboarding entry page', async () => {
    const { proxy, request } = await load()

    const response = await proxy(request('/onboarding'))

    expect(response.status).toBe(307)
    expect(new URL(response.headers.get('location') ?? '').pathname).toBe('/')
  })
})
