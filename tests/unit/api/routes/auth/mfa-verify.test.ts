import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock(
  '@tacticus/app-core/logger',
  () => import('@/tests/helpers/logger-mock')
)

const FACTOR_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_FACTOR_ID = '22222222-2222-4222-8222-222222222222'
const USER_ID = '00000000-0000-4000-8000-00000000000a'

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  challengeAndVerify: vi.fn(),
  consumeMfaAttempt: vi.fn(),
  assertUnbannedAuthUser: vi.fn()
}))

vi.mock('@/app/lib/api/session-user', () => ({
  assertUnbannedAuthUser: mocks.assertUnbannedAuthUser
}))

vi.mock('@/app/lib/auth/server', () => ({
  createRouteAuthClient: vi.fn(async () => ({
    client: {
      auth: {
        getUser: mocks.getUser,
        mfa: { challengeAndVerify: mocks.challengeAndVerify }
      }
    },
    applyCookies: <T,>(response: T) => response
  }))
}))

vi.mock('@/app/lib/auth/mfa-attempt-limit', () => ({
  consumeMfaAttempt: mocks.consumeMfaAttempt
}))

import { POST } from '@/app/api/auth/mfa/verify/route'

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/auth/mfa/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })

const signedIn = () =>
  mocks.getUser.mockResolvedValue({
    data: {
      user: {
        id: USER_ID,
        factors: [{ id: FACTOR_ID, factor_type: 'totp', status: 'verified' }]
      }
    },
    error: null
  })

describe('POST /api/auth/mfa/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    signedIn()
    mocks.consumeMfaAttempt.mockResolvedValue({ allowed: true })
    mocks.challengeAndVerify.mockResolvedValue({ data: {}, error: null })
  })

  it('verifies a code for the account’s own factor', async () => {
    const response = await POST(
      request({ factorId: FACTOR_ID, code: '123 456' })
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(mocks.consumeMfaAttempt).toHaveBeenCalledWith(USER_ID)
    expect(mocks.challengeAndVerify).toHaveBeenCalledWith({
      factorId: FACTOR_ID,
      code: '123456'
    })
  })

  it.each([
    [{ factorId: 'not-a-uuid', code: '123456' }],
    [{ factorId: FACTOR_ID, code: '12345' }],
    [{ factorId: FACTOR_ID }],
    [null]
  ])('rejects a malformed body %j without spending budget', async (body) => {
    const response = await POST(request(body))
    expect(response.status).toBe(400)
    expect((await response.json()).error.code).toBe('mfa_verification_failed')
    expect(mocks.consumeMfaAttempt).not.toHaveBeenCalled()
    expect(mocks.challengeAndVerify).not.toHaveBeenCalled()
  })

  it('refuses without a session', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    const response = await POST(
      request({ factorId: FACTOR_ID, code: '123456' })
    )
    expect(response.status).toBe(401)
    expect((await response.json()).error.code).toBe('session_not_found')
    expect(mocks.challengeAndVerify).not.toHaveBeenCalled()
  })

  it('refuses a banned account before spending budget', async () => {
    mocks.assertUnbannedAuthUser.mockRejectedValueOnce(
      Object.assign(new Error('Account suspended'), { statusCode: 403 })
    )
    const response = await POST(
      request({ factorId: FACTOR_ID, code: '123456' })
    )
    expect(response.status).toBeGreaterThanOrEqual(400)
    expect(mocks.consumeMfaAttempt).not.toHaveBeenCalled()
    expect(mocks.challengeAndVerify).not.toHaveBeenCalled()
  })

  it('refuses a factor that belongs to another account', async () => {
    const response = await POST(
      request({ factorId: OTHER_FACTOR_ID, code: '123456' })
    )
    expect(response.status).toBe(404)
    expect((await response.json()).error.code).toBe('mfa_factor_not_found')
    expect(mocks.consumeMfaAttempt).not.toHaveBeenCalled()
    expect(mocks.challengeAndVerify).not.toHaveBeenCalled()
  })

  it('returns 429 with Retry-After once the budget is spent, without asking the auth server', async () => {
    mocks.consumeMfaAttempt.mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 240
    })
    const response = await POST(
      request({ factorId: FACTOR_ID, code: '123456' })
    )
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('240')
    const body = await response.json()
    expect(body.error.code).toBe('over_request_rate_limit')
    expect(body.error.retryAfterSeconds).toBe(240)
    expect(mocks.challengeAndVerify).not.toHaveBeenCalled()
  })

  it('passes the auth server’s rejection through', async () => {
    mocks.challengeAndVerify.mockResolvedValue({
      data: null,
      error: {
        code: 'mfa_verification_failed',
        message: 'Invalid TOTP code entered',
        status: 422
      }
    })
    const response = await POST(
      request({ factorId: FACTOR_ID, code: '123456' })
    )
    expect(response.status).toBe(422)
    expect((await response.json()).error.code).toBe('mfa_verification_failed')
  })

  describe('a temporarily unavailable auth server', () => {
    const retryable = (status: number) =>
      Object.assign(new Error('Service Unavailable'), {
        name: 'AuthRetryableFetchError',
        status
      })

    it.each([[0], [503]])(
      'answers 503, not 401, when the session lookup fails with status %i',
      async (status) => {
        mocks.getUser.mockResolvedValue({
          data: { user: null },
          error: retryable(status)
        })
        const response = await POST(
          request({ factorId: FACTOR_ID, code: '123456' })
        )
        expect(response.status).toBe(503)
        expect(response.headers.get('Retry-After')).toBeTruthy()
        const body = await response.json()
        expect(body.error.code).toBe('auth_unavailable')
        expect(body.error.message).not.toMatch(/session|invalid|expired/i)
        expect(mocks.consumeMfaAttempt).not.toHaveBeenCalled()
        expect(mocks.challengeAndVerify).not.toHaveBeenCalled()
      }
    )

    it('still answers 401 for a genuinely missing session error', async () => {
      mocks.getUser.mockResolvedValue({
        data: { user: null },
        error: Object.assign(new Error('Auth session missing!'), {
          name: 'AuthSessionMissingError',
          status: 400
        })
      })
      const response = await POST(
        request({ factorId: FACTOR_ID, code: '123456' })
      )
      expect(response.status).toBe(401)
      expect((await response.json()).error.code).toBe('session_not_found')
    })

    it.each([[0], [502], [500]])(
      'answers 503, not a failed code check, when the code check fails with status %i',
      async (status) => {
        mocks.challengeAndVerify.mockResolvedValue({
          data: null,
          error: retryable(status)
        })
        const response = await POST(
          request({ factorId: FACTOR_ID, code: '123456' })
        )
        expect(response.status).toBe(503)
        expect((await response.json()).error.code).toBe('auth_unavailable')
      }
    )

    it('keeps a wrong code a 4xx code failure', async () => {
      mocks.challengeAndVerify.mockResolvedValue({
        data: null,
        error: Object.assign(new Error('Invalid TOTP code entered'), {
          name: 'AuthApiError',
          code: 'mfa_verification_failed',
          status: 422
        })
      })
      const response = await POST(
        request({ factorId: FACTOR_ID, code: '123456' })
      )
      expect(response.status).toBe(422)
      expect((await response.json()).error.code).toBe('mfa_verification_failed')
    })

    it('keeps the auth server limiter a 429', async () => {
      mocks.challengeAndVerify.mockResolvedValue({
        data: null,
        error: Object.assign(new Error('Too many requests'), {
          name: 'AuthApiError',
          code: 'over_request_rate_limit',
          status: 429
        })
      })
      const response = await POST(
        request({ factorId: FACTOR_ID, code: '123456' })
      )
      expect(response.status).toBe(429)
    })
  })
})
