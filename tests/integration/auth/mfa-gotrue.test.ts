// @vitest-environment node
/**
 * Two-factor rules against a real auth server (GoTrue) with TOTP enrolment and verification
 * switched on. Requires RUN_MFA_TESTS=1 and a local Supabase auth URL; skipped otherwise.
 * Creates throwaway accounts with invented addresses on the local server only.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { guardAuthClientWithMfa } from '@/app/lib/auth/mfa-guard'
import {
  classifyMfaError,
  hasVerifiedFactor,
  MFA_INSUFFICIENT_AAL_CODE,
  readAssuranceLevel
} from '@/app/lib/auth/mfa'

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || ''
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''

const isLocalUrl = (value: string) => {
  try {
    const { hostname } = new URL(value)
    return ['localhost', '127.0.0.1', '::1'].includes(hostname)
  } catch {
    return false
  }
}

const shouldRun =
  ['1', 'true', 'yes'].includes(
    (process.env.RUN_MFA_TESTS || '').toLowerCase()
  ) &&
  Boolean(SUPABASE_URL && SUPABASE_ANON_KEY) &&
  isLocalUrl(SUPABASE_URL)

const describeMfa = shouldRun ? describe : describe.skip

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** RFC 6238 (SHA-1, 30 s, 6 digits): enough to act as the authenticator app. */
function totpCode(secret: string): string {
  let bits = ''
  for (const char of secret.replace(/=+$/, '').toUpperCase()) {
    bits += BASE32.indexOf(char).toString(2).padStart(5, '0')
  }
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2))
  )
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hmac = createHmac('sha1', key).update(counter).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
  return String(value).padStart(6, '0')
}

const newClient = (): SupabaseClient =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  })

async function createAccount() {
  const email = `mfa-${randomBytes(6).toString('hex')}@example.test`
  const password = `Tmp-${randomBytes(9).toString('hex')}`
  const client = newClient()
  const { error } = await client.auth.signUp({ email, password })
  expect(error).toBeNull()
  const signIn = async () => {
    const fresh = newClient()
    const { error: signInError } = await fresh.auth.signInWithPassword({
      email,
      password
    })
    expect(signInError).toBeNull()
    return fresh
  }
  return { email, password, client, signIn }
}

async function enrolAndVerify(client: SupabaseClient) {
  const enrol = await client.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Authenticator app'
  })
  expect(enrol.error).toBeNull()
  const factorId = enrol.data!.id
  const secret = enrol.data!.totp.secret
  const challenge = await client.auth.mfa.challenge({ factorId })
  const verify = await client.auth.mfa.verify({
    factorId,
    challengeId: challenge.data!.id,
    code: totpCode(secret)
  })
  expect(verify.error).toBeNull()
  return { factorId, secret }
}

const tokenOf = async (client: SupabaseClient) =>
  (await client.auth.getSession()).data.session!.access_token

describeMfa('two-factor rules against a real auth server', () => {
  it('leaves an account without a verified factor alone, even with a pending one', async () => {
    const account = await createAccount()
    const plain = guardAuthClientWithMfa(await account.signIn())
    expect((await plain.auth.getUser()).data.user).not.toBeNull()

    const enrol = await account.client.auth.mfa.enroll({ factorType: 'totp' })
    expect(enrol.error).toBeNull()
    const pending = guardAuthClientWithMfa(await account.signIn())
    const { data } = await pending.auth.getUser()
    expect(data.user).not.toBeNull()
    expect(hasVerifiedFactor(data.user)).toBe(false)
  })

  it('refuses a password-only session once a factor is verified, and accepts it after the code', async () => {
    const account = await createAccount()
    const { factorId, secret } = await enrolAndVerify(account.client)

    // The session that enrolled already passed the code step.
    expect(readAssuranceLevel(await tokenOf(account.client))).toBe('aal2')
    expect(
      (await guardAuthClientWithMfa(account.client).auth.getUser()).data.user
    ).not.toBeNull()

    const fresh = await account.signIn()
    expect(readAssuranceLevel(await tokenOf(fresh))).toBe('aal1')
    const guarded = guardAuthClientWithMfa(fresh)
    const refused = await guarded.auth.getUser()
    expect(refused.data.user).toBeNull()
    expect((refused.error as { code?: string }).code).toBe(
      MFA_INSUFFICIENT_AAL_CODE
    )

    const challenge = await fresh.auth.mfa.challenge({ factorId })
    const verify = await fresh.auth.mfa.verify({
      factorId,
      challengeId: challenge.data!.id,
      code: totpCode(secret)
    })
    expect(verify.error).toBeNull()
    expect(readAssuranceLevel(await tokenOf(fresh))).toBe('aal2')
    expect((await guarded.auth.getUser()).data.user).not.toBeNull()

    // A token refresh keeps the assurance level.
    const refreshed = await fresh.auth.refreshSession()
    expect(readAssuranceLevel(refreshed.data.session!.access_token)).toBe(
      'aal2'
    )
  })

  it('reports the failures the forms classify', async () => {
    const account = await createAccount()
    const { factorId } = await enrolAndVerify(account.client)
    const fresh = await account.signIn()

    const challenge = await fresh.auth.mfa.challenge({ factorId })
    const wrong = await fresh.auth.mfa.verify({
      factorId,
      challengeId: challenge.data!.id,
      code: '000000'
    })
    expect(classifyMfaError(wrong.error)).toBe('invalid_code')

    // Password change, factor removal and a new factor all need the code step first.
    const password = await fresh.auth.updateUser({
      password: 'Another-Pw-1234'
    })
    expect((password.error as { code?: string }).code).toBe(
      MFA_INSUFFICIENT_AAL_CODE
    )
    expect(classifyMfaError(password.error)).toBe('session')
    const unenroll = await fresh.auth.mfa.unenroll({ factorId })
    expect((unenroll.error as { code?: string }).code).toBe(
      MFA_INSUFFICIENT_AAL_CODE
    )
    const second = await fresh.auth.mfa.enroll({ factorType: 'totp' })
    expect((second.error as { code?: string }).code).toBe(
      MFA_INSUFFICIENT_AAL_CODE
    )
  })

  it('ends other sessions when asked, and the signed-in one keeps working', async () => {
    const account = await createAccount()
    const other = await account.signIn()
    await enrolAndVerify(account.client)

    const { error } = await account.client.auth.signOut({ scope: 'others' })
    expect(error).toBeNull()
    expect((await other.auth.getUser()).data.user).toBeNull()
    expect((await account.client.auth.getUser()).data.user).not.toBeNull()
  })

  it('lets a verified account remove its factor from a challenged session', async () => {
    const account = await createAccount()
    const { factorId } = await enrolAndVerify(account.client)

    const removed = await account.client.auth.mfa.unenroll({ factorId })
    expect(removed.error).toBeNull()
    const after = guardAuthClientWithMfa(await account.signIn())
    expect((await after.auth.getUser()).data.user).not.toBeNull()
  })
})
