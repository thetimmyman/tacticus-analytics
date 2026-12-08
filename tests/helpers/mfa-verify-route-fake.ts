import { vi } from 'vitest'
import { MFA_VERIFY_ENDPOINT } from '@/app/lib/auth/mfa-client'

type AuthResult = {
  data?: { id?: string } | null
  error?: { status?: number } | null
}

/** Stands in for `/api/auth/mfa/verify`: challenge then verify, errors returned as the route does. */
export function installMfaVerifyRouteFake(auth: {
  challenge: (args: { factorId: string }) => Promise<AuthResult>
  verify: (args: {
    factorId: string
    challengeId: string
    code: string
  }) => Promise<AuthResult>
}) {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' }
    })
  const failed = (error: { status?: number }) =>
    json(error.status && error.status >= 400 ? error.status : 400, {
      ok: false,
      error
    })

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) !== MFA_VERIFY_ENDPOINT) return json(200, {})
      const { factorId, code } = JSON.parse(String(init?.body ?? '{}'))
      const challenge = await auth.challenge({ factorId })
      if (challenge.error || !challenge.data?.id) {
        return failed(challenge.error ?? {})
      }
      const verify = await auth.verify({
        factorId,
        challengeId: challenge.data.id,
        code
      })
      if (verify.error) return failed(verify.error)
      return json(200, { ok: true })
    }
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
