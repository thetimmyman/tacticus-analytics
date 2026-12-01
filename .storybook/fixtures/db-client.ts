/** Read-only synthetic data for explicitly declared native navigation stories.
 * This module is selected only by Storybook's resolver. Production uses the
 * real client. Unknown reads and every write are unsupported; no network or
 * credentials are used here. These fixtures qualify presentation, not auth.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@tacticus/app-core/types'

function scene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  if (
    !id.startsWith('navigation-mobile-nav--') &&
    id !== 'ui-mobile-primitives--corner-stack'
  )
    return null
  const inactive = id.endsWith('--inactive-account')
  const role = id.endsWith('--officer') ? 'officer' : 'member'
  return {
    inactive,
    role,
    userId: `example-${inactive ? 'inactive' : role}-user`
  }
}

/** Synthetic two-factor scenes for the sign-in stories; the story id picks the outcome. */
function mfaScene(): string | null {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('auth-two-factor--')
    ? id.slice('auth-two-factor--'.length)
    : null
}

const exampleFactor = {
  id: 'example-factor',
  status: 'verified',
  friendly_name: 'Authenticator app',
  created_at: '2030-01-02T00:00:00Z'
}

function mfaVerifyResult() {
  const scene = mfaScene() ?? ''
  if (scene.includes('wrong-code'))
    return {
      data: null,
      error: { code: 'mfa_verification_failed', message: 'invalid' }
    }
  if (scene.includes('expired-code'))
    return {
      data: null,
      error: { code: 'mfa_challenge_expired', message: 'expired' }
    }
  if (scene.includes('locked'))
    return {
      data: null,
      error: {
        status: 429,
        code: 'over_request_rate_limit',
        message: 'rate limit'
      }
    }
  return { data: {}, error: null }
}

const mfaApi = {
  getAuthenticatorAssuranceLevel: async () => ({
    data: { currentLevel: 'aal1', nextLevel: 'aal2' },
    error: null
  }),
  listFactors: async () => {
    const scene = mfaScene() ?? ''
    const enrolled =
      scene.startsWith('enrolled') || scene.startsWith('challenge')
    return {
      data: { all: [], totp: enrolled ? [exampleFactor] : [] },
      error: null
    }
  },
  enroll: async () => ({
    data: {
      id: 'example-pending',
      totp: {
        qr_code:
          "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='176' height='176' viewBox='0 0 8 8' shape-rendering='crispEdges'><rect width='8' height='8' fill='white'/><path d='M0 0h3v3H0zM5 0h3v3H5zM0 5h3v3H0zM4 4h1v1H4zM6 5h2v1H6zM5 7h1v1H5z'/></svg>",
        secret: 'JBSWY3DPEHPK3PXP',
        uri: ''
      }
    },
    error: null
  }),
  challenge: async () => ({ data: { id: 'example-challenge' }, error: null }),
  verify: async () => mfaVerifyResult(),
  unenroll: async () => ({ data: {}, error: null })
}

function unsupported(): never {
  throw new Error('This Storybook data fixture does not admit that operation.')
}

function resolved<T>(data: T) {
  const result = Promise.resolve({ data, error: null, status: 200 })
  return Object.assign(result, {
    abortSignal: (_signal: AbortSignal) => result
  })
}

const client = {
  auth: {
    getUser: async () => ({
      data: { user: scene() ? { id: scene()!.userId } : null },
      error: null
    }),
    getSession: async () => ({
      data: { session: mfaScene() ? { access_token: 'example' } : null },
      error: null
    }),
    mfa: mfaApi,
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => (mfaScene() ? { error: null } : unsupported())
  },
  from(table: string) {
    if (table !== 'player_with_cluster') return unsupported()
    const chain = {
      select(fields: string) {
        if (
          fields !==
          'guild_code, cluster_code, role, display_name, theme_preference'
        )
          return unsupported()
        return chain
      },
      eq(key: string, value: string) {
        if (key !== 'user_id' || value !== scene()?.userId) return unsupported()
        return chain
      },
      single() {
        const current = scene()
        return resolved(
          !current || current.inactive
            ? null
            : {
                guild_code: 'EXAMPLE',
                cluster_code: null,
                role: current.role,
                display_name: 'Example Vanguard with a long display name',
                theme_preference: 'dark'
              }
        )
      }
    }
    return chain
  },
  rpc(name: string, args: Record<string, unknown>) {
    if (!scene()) return unsupported()
    if (
      name === 'get_duplicate_display_labels' &&
      Object.keys(args).length === 0
    )
      return resolved([])
    if (
      name === 'get_distinct_seasons_for_guild' &&
      args.p_guild === 'EXAMPLE'
    ) {
      return resolved(['112', '111'])
    }
    return unsupported()
  }
}

export function dbClient(): SupabaseClient<Database> {
  return client as unknown as SupabaseClient<Database>
}

export const storageClient = unsupported
export const authenticatedDbClient = unsupported
export const assertClientSession = unsupported
