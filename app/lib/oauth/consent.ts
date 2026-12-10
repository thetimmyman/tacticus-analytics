/** Client-safe helpers shared by the OAuth consent page and the connected-apps panel. */

const AUTHORIZATION_ID_SHAPE = /^[A-Za-z0-9_-]{1,128}$/u

export function parseAuthorizationId(
  raw: string | string[] | null | undefined
): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  const trimmed = value?.trim()
  return trimmed && AUTHORIZATION_ID_SHAPE.test(trimmed) ? trimmed : null
}

export function consentPath(authorizationId: string): string {
  return `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`
}

export function loginPathForConsent(authorizationId: string): string {
  return `/auth/login?redirectTo=${encodeURIComponent(consentPath(authorizationId))}`
}

const SCOPE_DESCRIPTIONS: Record<string, string> = {
  openid: 'Confirm who you are',
  email: 'See your email address',
  profile: 'See your basic profile'
}

export interface ScopeDescription {
  scope: string
  label: string
}

export function describeScopes(scope: string | string[]): ScopeDescription[] {
  const list = Array.isArray(scope) ? scope : scope.split(/\s+/u)
  return [...new Set(list.filter(Boolean))].map((item) => ({
    scope: item,
    label: SCOPE_DESCRIPTIONS[item] ?? item
  }))
}

const BLOCKED_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'blob:',
  'file:'
])

/** The authorization server builds this URL; still refuse script-capable schemes. */
export function safeClientRedirect(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    return BLOCKED_SCHEMES.has(url.protocol) ? null : url.toString()
  } catch {
    return null
  }
}

/** Host shown to users so a look-alike client name is not the only signal. */
export function displayHost(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    return url.host || url.protocol.replace(/:$/u, '')
  } catch {
    return null
  }
}
