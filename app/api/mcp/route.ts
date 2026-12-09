import { handleMcpPost, methodNotAllowed } from '@/app/lib/mcp/server'
import { defaultMcpDependencies } from '@/app/lib/mcp/default-deps'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Stateless Streamable HTTP MCP endpoint; bearer-token auth only, never cookies. */
export async function POST(request: Request): Promise<Response> {
  return handleMcpPost(request, defaultMcpDependencies)
}

/** No server-initiated stream and no sessions to end. */
export function GET(): Response {
  return methodNotAllowed()
}

export function DELETE(): Response {
  return methodNotAllowed()
}
