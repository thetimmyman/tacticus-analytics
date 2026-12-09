import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'

const logger = createComponentLogger('mcp.audit')

export type AdminReadEvent = {
  userId: string
  clientId: string
  tool: string
  guild: string | null
  userAgent: string | null
}

/** True only when the row was written; callers refuse the read otherwise. */
export async function recordAdminRead(event: AdminReadEvent): Promise<boolean> {
  try {
    // audit_logs has no authenticated INSERT grant: this must stay a service-role write.
    const service = serviceDb()
    const { error } = await service.from('audit_logs').insert({
      user_id: event.userId,
      action: 'ai_connector.admin_read',
      details: {
        tool: event.tool,
        guild: event.guild,
        client_id: event.clientId
      },
      user_agent: event.userAgent?.slice(0, 512) ?? null
    })
    if (error) {
      logger.error(
        { err: error, tool: event.tool },
        'AI connector audit write failed'
      )
      return false
    }
    return true
  } catch (err) {
    logger.error({ err, tool: event.tool }, 'AI connector audit write threw')
    return false
  }
}
