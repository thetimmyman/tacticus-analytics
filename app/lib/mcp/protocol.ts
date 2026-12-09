import {
  findTool,
  listToolDescriptors,
  McpToolError,
  type ToolContext
} from './tools'
import { createComponentLogger } from '@/app/lib/logging'

const logger = createComponentLogger('mcp.protocol')

export const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26'
] as const
const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0]

export const JSONRPC = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603
} as const

type JsonRpcId = string | number | null

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: JsonRpcId; result: unknown }
  | { jsonrpc: '2.0'; id: JsonRpcId; error: { code: number; message: string } }

function ok(id: JsonRpcId, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result }
}

export function rpcError(
  id: JsonRpcId,
  code: number,
  message: string
): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

type JsonRpcMessage = {
  jsonrpc: '2.0'
  id?: JsonRpcId
  method?: unknown
  params?: unknown
}

function isMessage(value: unknown): value is JsonRpcMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    (value as { jsonrpc?: unknown }).jsonrpc === '2.0'
  )
}

function negotiateVersion(params: unknown): string {
  const requested =
    params && typeof params === 'object'
      ? (params as { protocolVersion?: unknown }).protocolVersion
      : undefined
  return typeof requested === 'string' &&
    (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : LATEST_PROTOCOL_VERSION
}

async function callTool(params: unknown, ctx: ToolContext) {
  const { name, arguments: args } = (params ?? {}) as {
    name?: unknown
    arguments?: unknown
  }
  const tool = typeof name === 'string' ? findTool(name) : undefined
  if (!tool) return { invalid: `Unknown tool: ${String(name)}` }

  const parsed = tool.input.safeParse(args ?? {})
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'arguments'}: ${i.message}`)
      .join('; ')
    return { invalid: `Invalid arguments for ${tool.name}: ${detail}` }
  }

  try {
    const value = await tool.run(parsed.data, ctx)
    return {
      result: {
        content: [{ type: 'text', text: JSON.stringify(value) }],
        structuredContent: value,
        isError: false
      }
    }
  } catch (error) {
    const message =
      error instanceof McpToolError
        ? error.message
        : 'The tool failed. Try again later.'
    if (!(error instanceof McpToolError)) {
      logger.error({ err: error, tool: tool.name }, 'AI connector tool failed')
    }
    return {
      result: { content: [{ type: 'text', text: message }], isError: true }
    }
  }
}

/**
 * Handles one JSON-RPC message. Returns null for notifications (HTTP 202).
 * Stateless: no session id, no server-initiated messages.
 */
export async function handleMessage(
  message: unknown,
  ctx: ToolContext
): Promise<JsonRpcResponse | null> {
  if (!isMessage(message) || typeof message.method !== 'string') {
    return rpcError(null, JSONRPC.INVALID_REQUEST, 'Invalid JSON-RPC request')
  }
  const isNotification = !('id' in message) || message.id === undefined
  if (isNotification) return null
  const id = message.id ?? null

  switch (message.method) {
    case 'initialize':
      return ok(id, {
        protocolVersion: negotiateVersion(message.params),
        capabilities: { tools: { listChanged: false } },
        serverInfo: {
          name: 'tacticus-analytics',
          title: 'Tacticus Analytics',
          version: '1.0.0'
        },
        instructions:
          'Read-only access to Tacticus Analytics guild data. Tools default to your own guild and the latest season.'
      })
    case 'ping':
      return ok(id, {})
    case 'tools/list':
      return ok(id, { tools: listToolDescriptors() })
    case 'tools/call': {
      const outcome = await callTool(message.params, ctx)
      return 'invalid' in outcome
        ? rpcError(
            id,
            JSONRPC.INVALID_PARAMS,
            outcome.invalid ?? 'Invalid params'
          )
        : ok(id, outcome.result)
    }
    default:
      return rpcError(
        id,
        JSONRPC.METHOD_NOT_FOUND,
        `Method not found: ${message.method}`
      )
  }
}
