import { describe, expect, it } from 'vitest'
import {
  buildChallengePath,
  classifyMfaError,
  hasVerifiedFactor,
  isMfaChallengeRequired,
  normalizeTotpCode,
  readAssuranceLevel,
  toFactorSummaries,
  totpFactorSummaries,
  userFacingMfaError
} from '@/app/lib/auth/mfa'
import { isAuthServerUnavailable } from '@/app/lib/auth/availability'

function tokenWith(claims: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.signature`
}

const verifiedTotp = { factor_type: 'totp', status: 'verified' }
const pendingTotp = { factor_type: 'totp', status: 'unverified' }

describe('readAssuranceLevel', () => {
  it('reads aal2 and treats every other claim as aal1', () => {
    expect(readAssuranceLevel(tokenWith({ aal: 'aal2' }))).toBe('aal2')
    expect(readAssuranceLevel(tokenWith({ aal: 'aal1' }))).toBe('aal1')
    expect(readAssuranceLevel(tokenWith({}))).toBe('aal1')
    expect(readAssuranceLevel(tokenWith({ aal: 'AAL2' }))).toBe('aal1')
  })

  it('returns null for a missing or malformed token', () => {
    expect(readAssuranceLevel(null)).toBeNull()
    expect(readAssuranceLevel('')).toBeNull()
    expect(readAssuranceLevel('not-a-jwt')).toBeNull()
    expect(readAssuranceLevel('a.%%%.c')).toBeNull()
  })
})

describe('isMfaChallengeRequired', () => {
  const aal1 = tokenWith({ aal: 'aal1' })
  const aal2 = tokenWith({ aal: 'aal2' })

  it('requires a challenge for a verified factor on an aal1 session', () => {
    expect(
      isMfaChallengeRequired({ factors: [verifiedTotp] } as never, aal1)
    ).toBe(true)
  })

  it('passes a verified factor once the session is aal2', () => {
    expect(
      isMfaChallengeRequired({ factors: [verifiedTotp] } as never, aal2)
    ).toBe(false)
  })

  it('does not affect accounts without a verified factor', () => {
    expect(isMfaChallengeRequired({ factors: [] } as never, aal1)).toBe(false)
    expect(isMfaChallengeRequired({ factors: undefined } as never, aal1)).toBe(
      false
    )
    expect(isMfaChallengeRequired(null, aal1)).toBe(false)
    // A half-finished enrolment must never lock the account out.
    expect(
      isMfaChallengeRequired({ factors: [pendingTotp] } as never, aal1)
    ).toBe(false)
  })

  it('fails closed for an opted-in account when the token cannot be read', () => {
    expect(
      isMfaChallengeRequired({ factors: [verifiedTotp] } as never, null)
    ).toBe(true)
    expect(
      isMfaChallengeRequired({ factors: [verifiedTotp] } as never, 'garbage')
    ).toBe(true)
  })
})

describe('hasVerifiedFactor', () => {
  it('only counts verified TOTP factors', () => {
    expect(hasVerifiedFactor({ factors: [verifiedTotp] } as never)).toBe(true)
    expect(hasVerifiedFactor({ factors: [pendingTotp] } as never)).toBe(false)
    expect(
      hasVerifiedFactor({
        factors: [{ factor_type: 'phone', status: 'verified' }]
      } as never)
    ).toBe(false)
  })
})

describe('buildChallengePath', () => {
  it('carries a same-origin path through the challenge', () => {
    expect(buildChallengePath('/wars?season=3')).toBe(
      '/auth/mfa?redirectTo=%2Fwars%3Fseason%3D3'
    )
  })

  it('drops anything that is not a same-origin path', () => {
    expect(buildChallengePath('https://evil.example')).toBe('/auth/mfa')
    expect(buildChallengePath('//evil.example')).toBe('/auth/mfa')
    expect(buildChallengePath(null)).toBe('/auth/mfa')
  })
})

describe('normalizeTotpCode', () => {
  it('keeps six digits from a pasted, spaced code', () => {
    expect(normalizeTotpCode('123 456')).toBe('123456')
    expect(normalizeTotpCode('12a3-456789')).toBe('123456')
  })
})

describe('error mapping', () => {
  it('separates a wrong code, an expired code and a rate limit', () => {
    expect(classifyMfaError({ code: 'mfa_verification_failed' })).toBe(
      'invalid_code'
    )
    expect(classifyMfaError({ code: 'mfa_challenge_expired' })).toBe('expired')
    expect(
      classifyMfaError({ status: 429, code: 'over_request_rate_limit' })
    ).toBe('rate_limited')
    expect(classifyMfaError({ code: 'insufficient_aal' })).toBe('session')
    expect(classifyMfaError(null)).toBe('unavailable')
  })

  it('maps the errors a real auth server returns (captured from GoTrue v2.198)', () => {
    const wrongCode = {
      status: 422,
      code: 'mfa_verification_failed',
      message: 'Invalid TOTP code entered'
    }
    const staleChallenge = {
      status: 422,
      code: 'mfa_ip_address_mismatch',
      message: 'Challenge and verify IP addresses mismatch.'
    }
    const passwordAtAal1 = {
      status: 401,
      code: 'insufficient_aal',
      message:
        'AAL2 session is required to update email or password when MFA is enabled.'
    }
    const removeAtAal1 = {
      status: 422,
      code: 'insufficient_aal',
      message: 'AAL2 required to unenroll verified factor'
    }
    const unknownChallenge = {
      status: 422,
      code: 'mfa_factor_not_found',
      message: 'MFA factor with the provided challenge ID not found'
    }
    expect(classifyMfaError(wrongCode)).toBe('invalid_code')
    expect(classifyMfaError(passwordAtAal1)).toBe('session')
    expect(classifyMfaError(removeAtAal1)).toBe('session')
    // A consumed or mismatched challenge is retried with a fresh one: generic copy, never a code.
    expect(classifyMfaError(staleChallenge)).toBe('unavailable')
    expect(classifyMfaError(unknownChallenge)).toBe('unavailable')
    for (const error of [staleChallenge, unknownChallenge, removeAtAal1]) {
      expect(userFacingMfaError(error)).not.toMatch(/IP|AAL|factor|challenge/i)
    }
  })

  it('never shows a provider message, code or id to the user', () => {
    const text = userFacingMfaError({
      message: 'factor 8f2c-secret-id is bad',
      code: 'mfa_verification_failed'
    })
    expect(text).not.toMatch(/8f2c|secret|mfa_verification/)
    expect(userFacingMfaError({ status: 429 })).toMatch(/too many attempts/i)
  })
})

describe('toFactorSummaries', () => {
  it('maps factors to the shape the UI renders', () => {
    expect(
      toFactorSummaries([
        { id: 'f1', status: 'verified', friendly_name: 'Authenticator app' },
        { id: 'f2', status: 'unverified' }
      ])
    ).toEqual([
      {
        id: 'f1',
        friendlyName: 'Authenticator app',
        status: 'verified',
        createdAt: null
      },
      { id: 'f2', friendlyName: null, status: 'unverified', createdAt: null }
    ])
  })
})

describe('totpFactorSummaries', () => {
  it('keeps every authenticator-app factor, finished or not, and nothing else', () => {
    expect(
      totpFactorSummaries([
        { id: 't1', factor_type: 'totp', status: 'verified' },
        { id: 't2', factor_type: 'totp', status: 'unverified' },
        { id: 'p1', factor_type: 'phone', status: 'verified' },
        { id: 'w1', factor_type: 'webauthn', status: 'unverified' }
      ]).map((f) => [f.id, f.status])
    ).toEqual([
      ['t1', 'verified'],
      ['t2', 'unverified']
    ])
    expect(totpFactorSummaries(undefined)).toEqual([])
  })
})

describe('isAuthServerUnavailable', () => {
  it.each([
    [{ name: 'AuthRetryableFetchError', status: 0 }],
    [{ name: 'AuthRetryableFetchError', status: 504 }],
    [{ name: 'AuthApiError', status: 500 }],
    [{ status: 503 }],
    [{ status: 429 }]
  ])('treats %j as temporary', (error) => {
    expect(isAuthServerUnavailable(error)).toBe(true)
  })

  it.each([
    [null],
    [undefined],
    ['boom'],
    [{ name: 'AuthSessionMissingError', status: 400 }],
    [{ name: 'AuthApiError', status: 401, code: 'session_not_found' }],
    [{ name: 'AuthApiError', status: 403, code: 'bad_jwt' }],
    [{ name: 'AuthApiError', status: 422 }],
    [{ code: 'insufficient_aal', status: 401 }]
  ])('treats %j as a definite answer', (error) => {
    expect(isAuthServerUnavailable(error)).toBe(false)
  })
})
