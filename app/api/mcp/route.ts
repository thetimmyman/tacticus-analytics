import { NextResponse, type NextRequest } from 'next/server'
import { authenticateMcpRequest, type McpAuthFailure } from '@/app/lib/mcp/auth'
import {
  isMcpEnabled,
  MCP_SCOPES,
  protectedResourceMetadataUrl
} from '@/app/lib/mcp/config'
import { handleMessage, JSONRPC, rpcError } from '@/app/lib/mcp/protocol'
import { checkRateLimit } from '@/app/lib/middleware/rate-limit'
import { createComponentLogger } from '@/app/lib/logging'

export const dynamic = 'force-dynamic'

const logger = createComponentLogger('api.mcp')

const MAX_BODY_BYTES = 64 * 1024

// Bearer-only and no cookies, so any origin may call it (browser-based MCP clients).
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers':
    'Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
  'Access-Control-Max-Age': '86400'
}

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
) {
  return NextResponse.json(body, {
    status,
    headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store', ...headers }
  })
}

function notFound() {
  return new NextResponse(null, { status: 404 })
}

function challenge(failure: McpAuthFailure) {
  const parts = [
    `resource_metadata="${protectedResourceMetadataUrl()}"`,
    `scope="${MCP_SCOPES.join(' ')}"`
  ]
  if (failure.kind === 'invalid_token') {
    parts.unshift('error="invalid_token"')
    parts.push(`error_description="${failure.description}"`)
  }
  if (failure.kind === 'banned') {
    return json({ error: 'account_suspended' }, 403)
  }
  return json({ error: 'unauthorized' }, 401, {
    'WWW-Authenticate': `Bearer ${parts.join(', ')}`
  })
}

export function OPTIONS() {
  if (!isMcpEnabled()) return notFound()
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

/** No server-to-client stream: stateless JSON responses only. */
export function GET() {
  if (!isMcpEnabled()) return notFound()
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' })
}

export function DELETE() {
  if (!isMcpEnabled()) return notFound()
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' })
}

export async function POST(request: NextRequest) {
  if (!isMcpEnabled()) return notFound()

  let auth
  try {
    auth = await authenticateMcpRequest(request.headers.get('authorization'))
  } catch (err) {
    logger.error({ err }, 'AI connector authentication failed')
    return json(
      rpcError(null, JSONRPC.INTERNAL_ERROR, 'Authentication unavailable'),
      503
    )
  }
  if (!auth.ok) return challenge(auth.failure)
  const { caller } = auth

  // Own keys so connector traffic never spends the user's website budget. The
  // role picks the limiter's per-key cap: member (100/min) sits above the
  // 60/min endpoint limit, leader (500/min) matches the per-client limit.
  const perUser = await checkRateLimit(
    `mcp-user:${caller.user.id}`,
    '/api/mcp',
    'member'
  )
  const perClient = await checkRateLimit(
    `mcp-client:${caller.clientId}`,
    '/api/mcp/client',
    'leader'
  )
  const limited = !perUser.allowed
    ? perUser
    : !perClient.allowed
      ? perClient
      : null
  if (limited) {
    const retryAfter = Math.max(
      1,
      Math.ceil((limited.resetTime - Date.now()) / 1000)
    )
    return json(
      rpcError(null, JSONRPC.INTERNAL_ERROR, 'Rate limit exceeded'),
      429,
      { ...limited.headers, 'Retry-After': String(retryAfter) }
    )
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) {
    return json(
      rpcError(null, JSONRPC.INVALID_REQUEST, 'Request too large'),
      413
    )
  }
  let message: unknown
  try {
    message = JSON.parse(raw)
  } catch {
    return json(rpcError(null, JSONRPC.PARSE_ERROR, 'Parse error'), 400)
  }
  if (Array.isArray(message)) {
    return json(
      rpcError(
        null,
        JSONRPC.INVALID_REQUEST,
        'Batch requests are not supported'
      ),
      400
    )
  }

  const response = await handleMessage(message, {
    caller,
    userAgent: request.headers.get('user-agent')
  })
  if (response === null) {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS })
  }
  return json(response)
}
