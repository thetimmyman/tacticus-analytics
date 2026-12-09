import 'server-only'

/**
 * Connector configuration, derived from the existing Supabase and site settings.
 * Returns null when anything is missing or unparseable, so callers fail closed.
 */

export const MCP_ENDPOINT_PATH = '/api/mcp'
export const PROTECTED_RESOURCE_METADATA_PATH =
  '/.well-known/oauth-protected-resource'

/** Supabase Auth issues OAuth access tokens with this fixed audience. */
export const MCP_TOKEN_AUDIENCE = 'authenticated'

/** Scopes the Supabase authorization server can grant; data access is governed by RLS. */
export const MCP_SCOPES_SUPPORTED = ['openid', 'email', 'profile'] as const

export interface McpConfig {
  /** Canonical protected-resource identifier, e.g. https://app.example.com/api/mcp. */
  resource: string
  /** RFC 9728 metadata URL for the resource (path-inserted form). */
  resourceMetadataUrl: string
  /** Token issuer, which is also the authorization server identifier. */
  issuer: string
  jwksUrl: string
}

function parseUrl(raw: string | undefined): URL | null {
  if (!raw) return null
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

/** Public URLs must be https (plain http only on loopback). */
function parseHttpUrl(raw: string | undefined): URL | null {
  const url = parseUrl(raw)
  if (!url || url.protocol === 'https:') return url
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  return loopback ? url : null
}

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/u, '')
}

function readEnv(): Record<string, string | undefined> {
  return {
    SITE_URL: process.env.SITE_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    MCP_RESOURCE_URL: process.env.MCP_RESOURCE_URL,
    MCP_AUTH_ISSUER: process.env.MCP_AUTH_ISSUER,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_URL: process.env.SUPABASE_URL
  }
}

export function resolveMcpConfig(
  env: Record<string, string | undefined> = readEnv()
): McpConfig | null {
  const siteUrl = parseHttpUrl(env.SITE_URL || env.NEXT_PUBLIC_SITE_URL)
  const resourceUrl = parseHttpUrl(
    env.MCP_RESOURCE_URL ||
      (siteUrl ? `${siteUrl.origin}${MCP_ENDPOINT_PATH}` : undefined)
  )
  const publicSupabase = parseHttpUrl(env.NEXT_PUBLIC_SUPABASE_URL)
  const issuerUrl = parseHttpUrl(
    env.MCP_AUTH_ISSUER ||
      (publicSupabase
        ? `${withoutTrailingSlash(publicSupabase.href)}/auth/v1`
        : undefined)
  )
  // Keys come from the in-cluster URL when set (often plain http), like the other
  // server-side auth calls; trust still rests on the pinned issuer and algorithms.
  const jwksBase = parseUrl(env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)

  if (!resourceUrl || !issuerUrl || !jwksBase) return null

  const resource = withoutTrailingSlash(
    `${resourceUrl.origin}${resourceUrl.pathname}`
  )
  const resourcePath = new URL(resource).pathname

  return {
    resource,
    resourceMetadataUrl: `${resourceUrl.origin}${PROTECTED_RESOURCE_METADATA_PATH}${resourcePath === '/' ? '' : resourcePath}`,
    issuer: withoutTrailingSlash(issuerUrl.href),
    jwksUrl: `${withoutTrailingSlash(jwksBase.href)}/auth/v1/.well-known/jwks.json`
  }
}

/** RFC 9728 protected-resource metadata document. */
export function buildProtectedResourceMetadata(config: McpConfig) {
  return {
    resource: config.resource,
    authorization_servers: [config.issuer],
    scopes_supported: [...MCP_SCOPES_SUPPORTED],
    bearer_methods_supported: ['header'],
    resource_name: 'Tacticus Analytics'
  }
}
