import { NextRequest, NextResponse } from 'next/server'
import { createRouteAuthClient } from '@/app/lib/auth/server'
import { consumeMfaAttempt } from '@/app/lib/auth/mfa-attempt-limit'
import { MFA_CODE_LENGTH, normalizeTotpCode } from '@/app/lib/auth/mfa'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { createComponentLogger } from '@/app/lib/logging'
import { assertUnbannedAuthUser } from '@/app/lib/api/session-user'
import { isAuthServerUnavailable } from '@/app/lib/auth/availability'

const logger = createComponentLogger('api.auth.mfa.verify')

export const dynamic = 'force-dynamic'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type VerifyFailure = {
  code: string
  message: string
  status: number
  retryAfterSeconds?: number
}

const RETRY_AFTER_SECONDS = 5

/** The auth server could not answer: retryable, and neither a missing session nor a wrong code. */
function unavailable(): NextResponse {
  return fail(
    {
      code: 'auth_unavailable',
      message: 'Authentication service temporarily unavailable',
      status: 503,
      retryAfterSeconds: RETRY_AFTER_SECONDS
    },
    { 'Retry-After': String(RETRY_AFTER_SECONDS) }
  )
}

function fail(
  error: VerifyFailure,
  headers?: Record<string, string>
): NextResponse {
  return NextResponse.json(
    { ok: false, error },
    { status: error.status, headers }
  )
}

/**
 * Checks a two-factor code for the signed-in account. The browser must come here instead of
 * calling the auth server directly, so every check spends the per-account attempt budget.
 */
export const POST = withErrorHandler(
  async (request: NextRequest): Promise<Response> => {
    const body = (await request.json().catch(() => null)) as {
      factorId?: unknown
      code?: unknown
    } | null
    const factorId = typeof body?.factorId === 'string' ? body.factorId : ''
    const code =
      typeof body?.code === 'string' ? normalizeTotpCode(body.code) : ''
    if (!UUID_RE.test(factorId) || code.length !== MFA_CODE_LENGTH) {
      return fail({
        code: 'mfa_verification_failed',
        message: 'Invalid verification request',
        status: 400
      })
    }

    const { client: supabase, applyCookies } = await createRouteAuthClient(
      request,
      { guardMfa: false }
    )
    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser()
    if (isAuthServerUnavailable(userError)) {
      logger.warn({ status: userError?.status }, 'Auth server unavailable')
      return applyCookies(unavailable())
    }
    if (!user) {
      return applyCookies(
        fail({
          code: 'session_not_found',
          message: 'Sign-in session required',
          status: 401
        })
      )
    }
    await assertUnbannedAuthUser(user)

    // Only this account's own factors; checked before spending budget so bad ids cost nothing.
    const factor = user.factors?.find(
      (candidate) =>
        candidate.id === factorId && candidate.factor_type === 'totp'
    )
    if (!factor) {
      return applyCookies(
        fail({
          code: 'mfa_factor_not_found',
          message: 'Authenticator factor not found',
          status: 404
        })
      )
    }

    const attempt = await consumeMfaAttempt(user.id)
    if (!attempt.allowed) {
      logger.warn({ userId: user.id }, 'Two-factor attempt budget exhausted')
      return applyCookies(
        fail(
          {
            code: 'over_request_rate_limit',
            message: 'Too many attempts',
            status: 429,
            retryAfterSeconds: attempt.retryAfterSeconds
          },
          { 'Retry-After': String(attempt.retryAfterSeconds) }
        )
      )
    }

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code
    })
    // A 429 is the auth server's own limiter and stays a 429 for the challenge's pause.
    if (error && error.status !== 429 && isAuthServerUnavailable(error)) {
      logger.warn({ status: error.status }, 'Auth server unavailable')
      return applyCookies(unavailable())
    }
    if (error) {
      return applyCookies(
        fail({
          code: error.code ?? 'mfa_verification_failed',
          message: error.message || 'Verification failed',
          status: error.status && error.status >= 400 ? error.status : 400
        })
      )
    }
    return applyCookies(NextResponse.json({ ok: true }))
  }
)
