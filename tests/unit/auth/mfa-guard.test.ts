import { describe, expect, it, vi } from 'vitest'
import { guardAuthClientWithMfa } from '@/app/lib/auth/mfa-guard'

function tokenWith(aal: string): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'HS256' })}.${encode({ aal })}.signature`
}

function fakeClient(options: {
  factors?: Array<{ factor_type: string; status: string }>
  aal?: string
  error?: { message: string }
}) {
  const user = { id: 'user-1', factors: options.factors ?? [] }
  const getUser = vi.fn(async () =>
    options.error
      ? { data: { user: null }, error: options.error }
      : { data: { user }, error: null }
  )
  const getSession = vi.fn(async () => ({
    data: { session: { access_token: tokenWith(options.aal ?? 'aal1') } },
    error: null
  }))
  return { client: { auth: { getUser, getSession } }, getUser, getSession }
}

const verified = [{ factor_type: 'totp', status: 'verified' }]

describe('guardAuthClientWithMfa', () => {
  it('treats a verified-factor account on an aal1 session as signed out', async () => {
    const { client } = fakeClient({ factors: verified, aal: 'aal1' })
    const guarded = guardAuthClientWithMfa(client as never) as typeof client

    const result = await guarded.auth.getUser()

    expect(result.data.user).toBeNull()
    expect(result.error).toMatchObject({
      code: 'insufficient_aal',
      status: 401
    })
  })

  it('lets the same account through at aal2', async () => {
    const { client } = fakeClient({ factors: verified, aal: 'aal2' })
    const guarded = guardAuthClientWithMfa(client as never) as typeof client

    const result = await guarded.auth.getUser()

    expect(result.error).toBeNull()
    expect(result.data.user).toMatchObject({ id: 'user-1' })
  })

  it('leaves accounts without a verified factor untouched and skips the session read', async () => {
    const { client, getSession } = fakeClient({
      factors: [{ factor_type: 'totp', status: 'unverified' }],
      aal: 'aal1'
    })
    const guarded = guardAuthClientWithMfa(client as never) as typeof client

    const result = await guarded.auth.getUser()

    expect(result.data.user).toMatchObject({ id: 'user-1' })
    expect(getSession).not.toHaveBeenCalled()
  })

  it('passes auth-server errors through unchanged', async () => {
    const { client } = fakeClient({ error: { message: 'invalid JWT' } })
    const guarded = guardAuthClientWithMfa(client as never) as typeof client

    const result = await guarded.auth.getUser()

    expect(result.error).toEqual({ message: 'invalid JWT' })
  })

  it('checks the token it was given instead of the stored session', async () => {
    const { client, getSession } = fakeClient({
      factors: verified,
      aal: 'aal2'
    })
    const guarded = guardAuthClientWithMfa(client as never) as {
      auth: { getUser: (jwt?: string) => Promise<{ error: unknown }> }
    }

    const result = await guarded.auth.getUser(tokenWith('aal1'))

    expect(result.error).toMatchObject({ code: 'insufficient_aal' })
    expect(getSession).not.toHaveBeenCalled()
  })
})
