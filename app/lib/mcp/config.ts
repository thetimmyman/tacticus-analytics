/**
 * AI connector (MCP) configuration. The endpoint stays dark (404) until
 * AI_CONNECTOR_ENABLED=true, so it can ship before the auth server's OAuth
 * flow is switched on.
 */

export const MCP_PATH = '/api/mcp'
export const PROTECTED_RESOURCE_METADATA_PATH =
  '/.well-known/oauth-protected-resource'

/** Scopes the connector advertises. Every tool is read-only. */
export const MCP_SCOPES = ['openid', 'email', 'profile'] as const

export function isMcpEnabled(): boolean {
  return process.env.AI_CONNECTOR_ENABLED === 'true'
}

function trimSlash(value: string): string {
  return value.replace(/\/+$/, '')
}

/** Public origin of the site, e.g. https://example.com (no trailing slash). */
export function siteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || ''
  if (!raw) throw new Error('NEXT_PUBLIC_SITE_URL is not configured')
  return new URL(trimSlash(raw)).origin
}

/** The canonical resource identifier clients request tokens for. */
export function mcpResourceUrl(): string {
  return `${siteOrigin()}${MCP_PATH}`
}

/** RFC 9728 path-inserted metadata URL for the MCP resource. */
export function protectedResourceMetadataUrl(): string {
  return `${siteOrigin()}${PROTECTED_RESOURCE_METADATA_PATH}${MCP_PATH}`
}

/** OAuth authorization server issuer (the auth service's public URL). */
export function authorizationServerIssuer(): string {
  const explicit = process.env.MCP_AUTHORIZATION_SERVER
  if (explicit) return trimSlash(explicit)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL is not configured')
  return `${trimSlash(supabaseUrl)}/auth/v1`
}

export function protectedResourceMetadata() {
  return {
    resource: mcpResourceUrl(),
    authorization_servers: [authorizationServerIssuer()],
    scopes_supported: [...MCP_SCOPES],
    bearer_methods_supported: ['header'],
    resource_name: 'Tacticus Analytics',
    resource_documentation: `${siteOrigin()}/oauth/connected-apps`
  }
}
