// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { AuthClient } from '@supabase/supabase-js'
import { listAuthenticatorFactors } from '@/app/lib/auth/mfa-client'

/**
 * Runs the pinned auth SDK's own `mfa.listFactors()` against a canned `/user` reply, so the
 * factor list is built from the response shape the browser really gets, not a hand-made one.
 */
const STORAGE_KEY = 'example-auth-token'

function sdkWithFactors(factors: Record<string, unknown>[]) {
  const user = {
    id: '00000000-0000-4000-8000-0000000000aa',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2030-01-01T00:00:00Z',
    factors
  }
  const store = new Map<string, string>([
    [
      STORAGE_KEY,
      JSON.stringify({
        access_token: 'example-access-token',
        refresh_token: 'example-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user
      })
    ]
  ])
  const fetchStub = vi.fn(async (input: RequestInfo | URL) => {
    expect(String(input)).toBe('https://auth.example.test/user')
    return new Response(JSON.stringify(user), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
  })
  const auth = new AuthClient({
    url: 'https://auth.example.test',
    storageKey: STORAGE_KEY,
    autoRefreshToken: false,
    persistSession: true,
    detectSessionInUrl: false,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key)
    },
    fetch: fetchStub as unknown as typeof fetch
  })
  return { auth }
}

const factor = (
  id: string,
  factor_type: string,
  status: 'verified' | 'unverified'
) => ({
  id,
  factor_type,
  status,
  friendly_name: `${factor_type} ${id}`,
  created_at: '2030-01-02T00:00:00Z',
  updated_at: '2030-01-02T00:00:00Z'
})

describe('listAuthenticatorFactors with the pinned SDK', () => {
  it('sees an unfinished authenticator setup that the SDK leaves out of its totp bucket', async () => {
    const client = sdkWithFactors([
      factor('t-pending', 'totp', 'unverified'),
      factor('p-verified', 'phone', 'verified'),
      factor('p-pending', 'phone', 'unverified')
    ])

    // The SDK's own buckets: unverified factors are only in `all`.
    const raw = await client.auth.mfa.listFactors()
    expect(raw.data?.totp).toEqual([])

    const result = await listAuthenticatorFactors(client)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.pending.map((f) => f.id)).toEqual(['t-pending'])
    expect(result.data.verified).toEqual([])
    expect(result.data.all.map((f) => f.id)).toEqual(['t-pending'])
  })

  it('splits verified and unfinished authenticators and leaves other types out', async () => {
    const client = sdkWithFactors([
      factor('t-verified', 'totp', 'verified'),
      factor('t-pending', 'totp', 'unverified'),
      factor('w-verified', 'webauthn', 'verified')
    ])

    const result = await listAuthenticatorFactors(client)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.verified.map((f) => f.id)).toEqual(['t-verified'])
    expect(result.data.pending.map((f) => f.id)).toEqual(['t-pending'])
  })

  it('reports a fresh account with no factors as empty, not failed', async () => {
    const result = await listAuthenticatorFactors(sdkWithFactors([]))

    expect(result).toEqual({
      ok: true,
      data: { all: [], verified: [], pending: [] }
    })
  })
})
