import 'server-only'

import { serviceDb, tokenDb } from '@/app/lib/db'
import { assertUnbannedAuthUser } from '@/app/lib/api/session-user'
import { resolveMcpConfig } from './config'
import { getRemoteJwks } from './token'
import { checkMcpRateLimit } from './rate-limit'
import { auditAdminToolCall, verifyAppAdmin } from './admin'
import type { McpDependencies } from './server'

/** Production wiring: the same ban ledger check every session route uses. */
export const defaultMcpDependencies: McpDependencies = {
  config: () => resolveMcpConfig(),
  getKey: (config) => getRemoteJwks(config.jwksUrl),
  async getUser(token) {
    const { data, error } = await tokenDb(token).auth.getUser(token)
    if (error) {
      // 4xx: the auth server rejected the session. Anything else is an outage.
      if (
        typeof error.status === 'number' &&
        error.status >= 400 &&
        error.status < 500
      ) {
        return null
      }
      throw error
    }
    return data.user
  },
  assertUnbanned: (user) => assertUnbannedAuthUser(user),
  rateLimit: (principal) => checkMcpRateLimit(principal),
  verifyAdmin: (userId) => verifyAppAdmin(userId),
  audit: (entry) => auditAdminToolCall(entry),
  userClient: (token) => tokenDb(token),
  adminClient: () => serviceDb()
}
