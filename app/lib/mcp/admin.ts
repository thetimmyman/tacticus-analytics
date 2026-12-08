import 'server-only'

import type { Json, TypedSupabaseClient } from '@tacticus/app-core/types'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
import { isAppAdminProfile } from '@/app/lib/auth/app-admin'

const logger = createComponentLogger('mcp.admin')

export const MCP_ADMIN_AUDIT_ACTION = 'mcp.admin_tool_call'

export class McpAdminVerificationError extends Error {
  constructor(cause: unknown) {
    super('Unable to verify app-admin status', { cause })
    this.name = 'McpAdminVerificationError'
  }
}

/**
 * Reads `is_app_admin` from the authoritative mapping row on every call; a
 * token claim or cached value is never trusted. Lookup errors throw, so
 * callers deny rather than guess.
 */
export async function verifyAppAdmin(
  userId: string,
  client: TypedSupabaseClient = serviceDb()
): Promise<boolean> {
  const { data, error } = await client
    .from('player_mapping')
    .select('is_app_admin')
    .eq('user_id', userId)
    .eq('is_current', true)
    .maybeSingle()

  if (error) {
    logger.error({ error, userId }, 'App-admin lookup failed closed')
    throw new McpAdminVerificationError(error)
  }
  return isAppAdminProfile(data)
}

export interface AdminToolAuditEntry {
  userId: string
  clientId: string
  tool: string
  args: Record<string, unknown>
  userAgent: string | null
}

/**
 * Writes the audit row before the tool runs. `audit_logs` only accepts
 * service-role inserts; a failed write throws so the call is refused.
 */
export async function auditAdminToolCall(
  entry: AdminToolAuditEntry,
  client: TypedSupabaseClient = serviceDb()
): Promise<void> {
  const { error } = await client.from('audit_logs').insert({
    user_id: entry.userId,
    action: MCP_ADMIN_AUDIT_ACTION,
    details: {
      tool: entry.tool,
      client_id: entry.clientId,
      args: JSON.parse(JSON.stringify(entry.args)) as Json
    },
    user_agent: entry.userAgent?.slice(0, 512) ?? null
  })

  if (error) {
    logger.error(
      { error, userId: entry.userId, tool: entry.tool },
      'Admin tool audit write failed; refusing call'
    )
    throw new Error('Admin audit write failed', { cause: error })
  }

  logger.info(
    {
      audit: MCP_ADMIN_AUDIT_ACTION,
      userId: entry.userId,
      clientId: entry.clientId,
      tool: entry.tool
    },
    'Admin connector tool call'
  )
}
