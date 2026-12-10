/**
 * Tells a temporary auth-server failure apart from a definite answer. A missing or
 * rejected session is a definite "signed out"; an unreachable or overloaded auth server
 * says nothing about the session, so callers must not record it as signed out.
 */

interface AuthErrorShape {
  name?: string | null
  status?: number | null
}

/** True for network failures, timeouts, 5xx and 429 replies from the auth server. */
export function isAuthServerUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { name, status } = error as AuthErrorShape
  // The SDK wraps network errors, aborts and gateway replies in this class.
  if (name === 'AuthRetryableFetchError') return true
  return typeof status === 'number' && (status >= 500 || status === 429)
}
