import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveMcpConfig } from '@/app/lib/mcp/config'
import { GET } from '@/app/.well-known/oauth-protected-resource/[[...resource]]/route'

const ENV = {
  SITE_URL: 'https://app.example.test',
  NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.test',
  SUPABASE_URL: 'http://supabase-internal.example.test:8000'
}

describe('resolveMcpConfig', () => {
  it('derives resource, issuer and JWKS from existing settings', () => {
    expect(
      resolveMcpConfig({
        ...ENV,
        SUPABASE_URL: 'https://internal.example.test'
      })
    ).toEqual({
      resource: 'https://app.example.test/api/mcp',
      resourceMetadataUrl:
        'https://app.example.test/.well-known/oauth-protected-resource/api/mcp',
      issuer: 'https://auth.example.test/auth/v1',
      jwksUrl: 'https://internal.example.test/auth/v1/.well-known/jwks.json'
    })
  })

  it('accepts a plain-http in-cluster URL for key fetches only', () => {
    expect(resolveMcpConfig(ENV)?.jwksUrl).toBe(
      'http://supabase-internal.example.test:8000/auth/v1/.well-known/jwks.json'
    )
    expect(
      resolveMcpConfig({
        ...ENV,
        NEXT_PUBLIC_SUPABASE_URL: 'http://auth.example.test'
      })
    ).toBeNull()
  })

  it('honours explicit overrides', () => {
    const config = resolveMcpConfig({
      ...ENV,
      SUPABASE_URL: undefined,
      MCP_RESOURCE_URL: 'https://www.example.test/api/mcp/',
      MCP_AUTH_ISSUER: 'https://issuer.example.test/auth/v1'
    })
    expect(config?.resource).toBe('https://www.example.test/api/mcp')
    expect(config?.issuer).toBe('https://issuer.example.test/auth/v1')
  })

  it.each([
    [{}],
    [{ SITE_URL: 'https://app.example.test' }],
    [
      {
        ...ENV,
        SITE_URL: 'http://app.example.test',
        NEXT_PUBLIC_SITE_URL: undefined
      }
    ],
    [{ ...ENV, NEXT_PUBLIC_SUPABASE_URL: 'not a url' }]
  ])(
    'returns null (fail closed) for incomplete or insecure settings %#',
    (env) => {
      expect(resolveMcpConfig(env)).toBeNull()
    }
  )
})

describe('protected resource metadata route', () => {
  afterEach(() => vi.unstubAllEnvs())

  function stubEnv() {
    vi.stubEnv('SITE_URL', 'https://app.example.test')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://auth.example.test')
    vi.stubEnv('MCP_RESOURCE_URL', '')
    vi.stubEnv('MCP_AUTH_ISSUER', '')
  }

  const req = new Request(
    'https://app.example.test/.well-known/oauth-protected-resource/api/mcp'
  )

  it.each([[undefined], [['api', 'mcp']]])(
    'serves RFC 9728 metadata for %j',
    async (resource) => {
      stubEnv()
      const res = await GET(req, { params: Promise.resolve({ resource }) })
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({
        resource: 'https://app.example.test/api/mcp',
        authorization_servers: ['https://auth.example.test/auth/v1'],
        scopes_supported: ['openid', 'email', 'profile'],
        bearer_methods_supported: ['header'],
        resource_name: 'Tacticus Analytics'
      })
    }
  )

  it('404s for other resource paths', async () => {
    stubEnv()
    const res = await GET(req, {
      params: Promise.resolve({ resource: ['api', 'other'] })
    })
    expect(res.status).toBe(404)
  })

  it('503s when unconfigured', async () => {
    vi.stubEnv('SITE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('MCP_RESOURCE_URL', '')
    const res = await GET(req, { params: Promise.resolve({}) })
    expect(res.status).toBe(503)
  })
})
