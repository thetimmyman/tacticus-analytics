import 'server-only'

import type { User } from '@supabase/supabase-js'
import type { JWTVerifyGetKey } from 'jose'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import versionData from '@/version.json'
import { AppError } from '@/app/lib/errors/AppError'
import { createComponentLogger } from '@/app/lib/logging'
import type { McpConfig } from './config'
import {
  extractBearerToken,
  McpTokenError,
  verifyMcpAccessToken,
  type VerifiedMcpToken
} from './token'
import type { McpRateLimitResult } from './rate-limit'
import type { AdminToolAuditEntry } from './admin'
import {
  describeTool,
  findTool,
  MCP_TOOLS,
  McpToolError,
  type McpTool,
  type McpToolContext
} from './tools'

const logger = createComponentLogger('mcp.server')

/** Newest first. Stateless Streamable HTTP: JSON responses, no sessions or SSE. */
export const MCP_PROTOCOL_VERSIONS = [
  '2026-07-28',
  '2025-11-25',
  '2025-06-18',
  '2025-03-26'
] as const

/** Assumed when a client omits the header, per the transport spec. */
const DEFAULT_HEADER_PROTOCOL_VERSION = '2025-03-26'
const MAX_BODY_BYTES = 64 * 1024

const SERVER_INFO = {
  name: 'tacticus-analytics',
  title: 'Tacticus Analytics',
  version: versionData.version
}

const INSTRUCTIONS =
  'Read-only Tacticus Analytics data. Player tools cover your own guild only. ' +
  'Seasons are guild raid season numbers; omit them to use the latest season.'

export interface McpDependencies {
  config: () => McpConfig | null
  getKey: (config: McpConfig) => JWTVerifyGetKey
  /** Confirms the token's session is still live with the auth server. */
  getUser: (token: string) => Promise<User | null>
  assertUnbanned: (user: User) => Promise<void>
  rateLimit: (principal: {
    userId: string
    clientId: string
  }) => Promise<McpRateLimitResult>
  verifyAdmin: (userId: string) => Promise<boolean>
  audit: (entry: AdminToolAuditEntry) => Promise<void>
  userClient: (token: string) => TypedSupabaseClient
  adminClient: () => TypedSupabaseClient
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
}

function json(body: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...headers }
  })
}

function challenge(
  config: McpConfig,
  error?: { code: 'invalid_token'; description: string }
): Response {
  const parts = [`Bearer resource_metadata="${config.resourceMetadataUrl}"`]
  if (error) {
    parts.push(
      `error="${error.code}"`,
      `error_description="${error.description}"`
    )
  }
  return json(
    {
      error: error?.code ?? 'unauthorized',
      error_description: error?.description ?? 'Bearer token required'
    },
    401,
    { 'WWW-Authenticate': parts.join(', ') }
  )
}

type JsonRpcId = string | number

function rpcResult(id: JsonRpcId, result: unknown) {
  return json({ jsonrpc: '2.0', id, result })
}

function rpcError(
  id: JsonRpcId | null,
  code: number,
  message: string,
  status = 200
) {
  return json({ jsonrpc: '2.0', id, error: { code, message } }, status)
}

const RPC = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toolResult(payload: Record<string, unknown>, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    structuredContent: payload,
    isError
  }
}

interface Principal extends VerifiedMcpToken {
  user: User
}

async function authenticate(
  request: Request,
  deps: McpDependencies,
  config: McpConfig
): Promise<Principal | Response> {
  let verified: VerifiedMcpToken
  try {
    const token = extractBearerToken(request.headers.get('authorization'))
    verified = await verifyMcpAccessToken(token, {
      getKey: deps.getKey(config),
      issuer: config.issuer
    })
  } catch (error) {
    if (error instanceof McpTokenError && error.reason === 'missing') {
      return challenge(config)
    }
    return challenge(config, {
      code: 'invalid_token',
      description: 'The access token is malformed, expired or not trusted'
    })
  }

  const limit = await deps.rateLimit(verified)
  if (!limit.allowed) {
    logger.warn(
      {
        userId: verified.userId,
        clientId: verified.clientId,
        scope: limit.scope
      },
      'MCP rate limit exceeded'
    )
    return json({ error: 'rate_limited', scope: limit.scope }, 429, {
      'Retry-After': String(limit.retryAfterSeconds)
    })
  }

  let user: User | null
  try {
    user = await deps.getUser(verified.token)
  } catch (error) {
    logger.error({ error }, 'MCP session check failed closed')
    return json({ error: 'temporarily_unavailable' }, 503, {
      'Retry-After': '5'
    })
  }
  if (!user || user.id.toLowerCase() !== verified.userId) {
    return challenge(config, {
      code: 'invalid_token',
      description: 'The session for this token has ended'
    })
  }

  try {
    await deps.assertUnbanned(user)
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 403) {
      return json({ error: 'account_suspended' }, 403)
    }
    logger.error({ error }, 'MCP ban check failed closed')
    return json({ error: 'temporarily_unavailable' }, 503, {
      'Retry-After': '5'
    })
  }

  return { ...verified, user }
}

async function canUseAdminTools(
  deps: McpDependencies,
  userId: string
): Promise<boolean | 'error'> {
  try {
    return (await deps.verifyAdmin(userId)) === true
  } catch {
    return 'error'
  }
}

function summarizeIssues(error: {
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>
}) {
  return error.issues
    .slice(0, 5)
    .map(
      (issue) =>
        `${issue.path.map(String).join('.') || '(arguments)'}: ${issue.message}`
    )
    .join('; ')
}

async function callTool(
  id: JsonRpcId,
  params: Record<string, unknown>,
  principal: Principal,
  deps: McpDependencies,
  request: Request
): Promise<Response> {
  const tool: McpTool | undefined = findTool(params.name)
  if (!tool) return rpcError(id, RPC.INVALID_PARAMS, 'Unknown tool')

  if (tool.tier === 'admin') {
    const admin = await canUseAdminTools(deps, principal.userId)
    if (admin === 'error') {
      return rpcError(id, RPC.INTERNAL_ERROR, 'Unable to verify access')
    }
    if (!admin) {
      logger.warn(
        {
          userId: principal.userId,
          clientId: principal.clientId,
          tool: tool.name
        },
        'Non-admin called an admin MCP tool'
      )
      // Same answer as a nonexistent tool, so admin tools are not discoverable.
      return rpcError(id, RPC.INVALID_PARAMS, 'Unknown tool')
    }
  }

  const rawArgs = params.arguments ?? {}
  const parsed = tool.input.safeParse(rawArgs)
  if (!parsed.success) {
    return rpcResult(
      id,
      toolResult(
        { error: `Invalid arguments: ${summarizeIssues(parsed.error)}` },
        true
      )
    )
  }

  if (tool.tier === 'admin') {
    try {
      await deps.audit({
        userId: principal.userId,
        clientId: principal.clientId,
        tool: tool.name,
        args: parsed.data,
        userAgent: request.headers.get('user-agent')
      })
    } catch {
      return rpcError(id, RPC.INTERNAL_ERROR, 'Audit unavailable; call refused')
    }
  }

  const ctx: McpToolContext = {
    userId: principal.userId,
    userClient: deps.userClient(principal.token),
    adminClient:
      tool.tier === 'admin'
        ? deps.adminClient
        : () => {
            throw new Error('Admin client is not available to player tools')
          }
  }

  try {
    return rpcResult(id, toolResult(await tool.run(ctx, parsed.data)))
  } catch (error) {
    if (error instanceof McpToolError) {
      return rpcResult(id, toolResult({ error: error.message }, true))
    }
    logger.error({ error, tool: tool.name }, 'MCP tool failed')
    return rpcResult(
      id,
      toolResult({ error: 'The query failed. Try again later.' }, true)
    )
  }
}

function negotiateVersion(requested: unknown): string {
  return typeof requested === 'string' &&
    (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : MCP_PROTOCOL_VERSIONS[0]
}

const CAPABILITIES = { tools: { listChanged: false } }

async function dispatch(
  message: Record<string, unknown>,
  principal: Principal,
  deps: McpDependencies,
  request: Request
): Promise<Response> {
  const id = message.id as JsonRpcId
  const params = isRecord(message.params) ? message.params : {}

  switch (message.method) {
    case 'initialize':
      return rpcResult(id, {
        protocolVersion: negotiateVersion(params.protocolVersion),
        capabilities: CAPABILITIES,
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS
      })
    case 'server/discover':
      return rpcResult(id, {
        supportedVersions: [...MCP_PROTOCOL_VERSIONS],
        capabilities: CAPABILITIES,
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS
      })
    case 'ping':
      return rpcResult(id, {})
    case 'tools/list': {
      // A failed admin lookup hides admin tools: fail closed.
      const admin = (await canUseAdminTools(deps, principal.userId)) === true
      const tools = MCP_TOOLS.filter((tool) => tool.tier === 'player' || admin)
      return rpcResult(id, { tools: tools.map(describeTool) })
    }
    case 'tools/call':
      return callTool(id, params, principal, deps, request)
    default:
      return rpcError(id, RPC.METHOD_NOT_FOUND, 'Method not found')
  }
}

/** Reads at most MAX_BODY_BYTES, even when no Content-Length was sent. */
async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (declared > MAX_BODY_BYTES) return null
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BODY_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

export async function handleMcpPost(
  request: Request,
  deps: McpDependencies
): Promise<Response> {
  const config = deps.config()
  if (!config) {
    logger.error('MCP connector is not configured; refusing requests')
    return json({ error: 'not_configured' }, 503)
  }

  const principal = await authenticate(request, deps, config)
  if (principal instanceof Response) return principal

  const headerVersion =
    request.headers.get('mcp-protocol-version') ??
    DEFAULT_HEADER_PROTOCOL_VERSION
  if (!(MCP_PROTOCOL_VERSIONS as readonly string[]).includes(headerVersion)) {
    return rpcError(
      null,
      RPC.INVALID_REQUEST,
      'Unsupported MCP-Protocol-Version',
      400
    )
  }

  if (
    !request.headers
      .get('content-type')
      ?.toLowerCase()
      .includes('application/json')
  ) {
    return json({ error: 'unsupported_media_type' }, 415)
  }

  const body = await readBody(request)
  if (body === null) return json({ error: 'payload_too_large' }, 413)

  let message: unknown
  try {
    message = JSON.parse(body)
  } catch {
    return rpcError(null, RPC.PARSE_ERROR, 'Parse error', 400)
  }

  if (!isRecord(message) || message.jsonrpc !== '2.0') {
    return rpcError(null, RPC.INVALID_REQUEST, 'Invalid request', 400)
  }

  if (typeof message.method !== 'string') {
    // A client response to a server request; this server never sends any.
    return 'result' in message || 'error' in message
      ? new Response(null, { status: 202 })
      : rpcError(null, RPC.INVALID_REQUEST, 'Invalid request', 400)
  }

  if (!('id' in message)) return new Response(null, { status: 202 })

  if (typeof message.id !== 'string' && typeof message.id !== 'number') {
    return rpcError(null, RPC.INVALID_REQUEST, 'Invalid request id', 400)
  }

  return dispatch(message, principal, deps, request)
}

export function methodNotAllowed(): Response {
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' })
}
