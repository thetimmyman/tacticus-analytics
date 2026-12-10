import { describe, expect, it, beforeAll } from 'vitest'
import { SignJWT } from 'jose'
import {
  extractBearerToken,
  McpTokenError,
  verifyMcpAccessToken
} from '@/app/lib/mcp/token'
import {
  CLIENT_ID,
  createTestKeys,
  forgeToken,
  ISSUER,
  PLAYER_ID,
  signToken,
  type TestKeys
} from './helpers'

let keys: TestKeys

beforeAll(async () => {
  keys = await createTestKeys()
})

async function expectInvalid(token: string) {
  await expect(
    verifyMcpAccessToken(token, { getKey: keys.getKey, issuer: ISSUER })
  ).rejects.toMatchObject({ reason: 'invalid' })
}

describe('extractBearerToken', () => {
  it('reports a missing header', () => {
    expect(() => extractBearerToken(null)).toThrow(McpTokenError)
    try {
      extractBearerToken(null)
    } catch (error) {
      expect((error as McpTokenError).reason).toBe('missing')
    }
  })

  it.each([
    'Basic abc',
    'Bearer',
    'Bearer not-a-jwt',
    'Bearer a.b',
    'Bearer a.b.c d',
    `Bearer ${'a'.repeat(9000)}.b.c`
  ])('rejects malformed header %#', (header) => {
    expect(() => extractBearerToken(header)).toThrow(
      expect.objectContaining({ reason: 'malformed' })
    )
  })

  it('accepts a compact JWS', () => {
    expect(extractBearerToken('Bearer aaa.bbb.ccc')).toBe('aaa.bbb.ccc')
  })
})

describe('verifyMcpAccessToken', () => {
  it('accepts an RS256 token and returns the user and client', async () => {
    const token = await signToken(keys)
    await expect(
      verifyMcpAccessToken(token, { getKey: keys.getKey, issuer: ISSUER })
    ).resolves.toMatchObject({ userId: PLAYER_ID, clientId: CLIENT_ID })
  })

  it('accepts an ES256 token', async () => {
    const token = await signToken(keys, { alg: 'ES256' })
    await expect(
      verifyMcpAccessToken(token, { getKey: keys.getKey, issuer: ISSUER })
    ).resolves.toMatchObject({ userId: PLAYER_ID })
  })

  it('accepts azp when client_id is absent', async () => {
    const token = await signToken(keys, {
      claims: { client_id: undefined, azp: 'synthetic-client' }
    })
    await expect(
      verifyMcpAccessToken(token, { getKey: keys.getKey, issuer: ISSUER })
    ).resolves.toMatchObject({ clientId: 'synthetic-client' })
  })

  it('rejects a bad signature (unpublished key, published kid)', async () => {
    await expectInvalid(await signToken(keys, { key: keys.rogue }))
  })

  it('rejects a tampered payload', async () => {
    const [header, , signature] = (await signToken(keys)).split('.')
    const payload = Buffer.from(
      JSON.stringify({
        sub: PLAYER_ID,
        role: 'authenticated',
        iss: ISSUER,
        aud: 'authenticated',
        exp: 9999999999,
        iat: 1,
        client_id: CLIENT_ID,
        is_app_admin: true
      })
    ).toString('base64url')
    await expectInvalid(`${header}.${payload}.${signature}`)
  })

  it('rejects an expired token', async () => {
    await expectInvalid(
      await signToken(keys, { expiresIn: Math.floor(Date.now() / 1000) - 120 })
    )
  })

  it('rejects the wrong issuer', async () => {
    await expectInvalid(
      await signToken(keys, { issuer: 'https://evil.example.test/auth/v1' })
    )
  })

  it('rejects the wrong audience', async () => {
    await expectInvalid(await signToken(keys, { audience: 'service_role' }))
  })

  it('rejects alg none', async () => {
    await expectInvalid(forgeToken({ alg: 'none', typ: 'JWT' }))
  })

  it('rejects HS256 even when signed with a shared secret', async () => {
    const secret = new TextEncoder().encode(
      'synthetic-shared-secret-at-least-32-bytes!'
    )
    const now = Math.floor(Date.now() / 1000)
    const token = await new SignJWT({
      role: 'authenticated',
      client_id: CLIENT_ID
    })
      .setProtectedHeader({ alg: 'HS256', kid: 'rsa-1' })
      .setSubject(PLAYER_ID)
      .setIssuer(ISSUER)
      .setAudience('authenticated')
      .setIssuedAt(now)
      .setExpirationTime(now + 600)
      .sign(secret)
    await expectInvalid(token)
  })

  it('rejects a plain web session token without a client id', async () => {
    await expectInvalid(
      await signToken(keys, { claims: { client_id: undefined } })
    )
  })

  it('rejects a non-authenticated role', async () => {
    await expectInvalid(await signToken(keys, { claims: { role: 'anon' } }))
  })

  it('rejects a non-UUID subject', async () => {
    await expectInvalid(
      await signToken(keys, { claims: { sub: 'not-a-uuid' } })
    )
  })
})
