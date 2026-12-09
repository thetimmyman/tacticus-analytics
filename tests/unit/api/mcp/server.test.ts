import { beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Errors } from '@/app/lib/errors/AppError'
import { handleMcpPost, MCP_PROTOCOL_VERSIONS } from '@/app/lib/mcp/server'
import { MCP_TOOLS } from '@/app/lib/mcp/tools'
import {
  ADMIN_ID,
  buildDeps,
  call,
  CLIENT_ID,
  createTestKeys,
  fakeSupabase,
  fakeUser,
  forgeToken,
  OTHER_GUILD,
  OWN_GUILD,
  playerDataResolver,
  PLAYER_ID,
  rpcRequest,
  signToken,
  TEST_CONFIG,
  type TestKeys
} from './helpers'

let keys: TestKeys
let playerToken: string

beforeAll(async () => {
  keys = await createTestKeys()
  playerToken = await signToken(keys)
})

const LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

async function rpc(response: Response) {
  return (await response.json()) as {
    result?: Record<string, any>
    error?: { code: number; message: string }
  }
}

describe('authentication', () => {
  it('fails closed with 503 when the connector is not configured', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken),
      buildDeps(keys, { config: () => null })
    )
    expect(res.status).toBe(503)
  })

  it('returns 401 with an RFC 9728 challenge when the token is missing', async () => {
    const res = await handleMcpPost(rpcRequest(LIST, null), buildDeps(keys))
    expect(res.status).toBe(401)
    const header = res.headers.get('www-authenticate') ?? ''
    expect(header).toMatch(/^Bearer /u)
    expect(header).toContain(
      `resource_metadata="${TEST_CONFIG.resourceMetadataUrl}"`
    )
    expect(header).not.toContain('error=')
  })

  it.each([
    ['malformed', async () => 'not-a-jwt'],
    ['bad signature', async () => signToken(keys, { key: keys.rogue })],
    [
      'expired',
      async () =>
        signToken(keys, { expiresIn: Math.floor(Date.now() / 1000) - 300 })
    ],
    [
      'wrong issuer',
      async () =>
        signToken(keys, { issuer: 'https://evil.example.test/auth/v1' })
    ],
    ['wrong audience', async () => signToken(keys, { audience: 'other' })],
    ['alg none', async () => forgeToken({ alg: 'none' })],
    [
      'HS256 confusion',
      async () => forgeToken({ alg: 'HS256', kid: 'rsa-1' }, 'c2lnbmF0dXJl')
    ]
  ])('returns 401 invalid_token for a %s token', async (_label, makeToken) => {
    const getUser = vi.fn()
    const res = await handleMcpPost(
      rpcRequest(LIST, await makeToken()),
      buildDeps(keys, { getUser })
    )
    expect(res.status).toBe(401)
    const header = res.headers.get('www-authenticate') ?? ''
    expect(header).toContain('error="invalid_token"')
    expect(header).toContain('resource_metadata=')
    expect(getUser).not.toHaveBeenCalled()
  })

  it('returns 401 when the auth server says the session has ended', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken),
      buildDeps(keys, { getUser: async () => null })
    )
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toContain('invalid_token')
  })

  it('returns 401 when the session user differs from the token subject', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken),
      buildDeps(keys, { getUser: async () => fakeUser(ADMIN_ID) })
    )
    expect(res.status).toBe(401)
  })

  it('fails closed with 503 when the session check errors', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken),
      buildDeps(keys, {
        getUser: async () => {
          throw new Error('auth unavailable')
        }
      })
    )
    expect(res.status).toBe(503)
  })

  it('rejects a banned user with 403', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken),
      buildDeps(keys, {
        assertUnbanned: async () => {
          throw Errors.forbidden('Account suspended', {
            code: 'ACCOUNT_BANNED'
          })
        }
      })
    )
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'account_suspended' })
  })

  it('fails closed with 503 when the ban lookup errors', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken),
      buildDeps(keys, {
        assertUnbanned: async () => {
          throw new Error('Unable to verify account access')
        }
      })
    )
    expect(res.status).toBe(503)
  })
})

describe('rate limits', () => {
  it.each(['user', 'client'] as const)(
    'returns 429 with Retry-After when the %s limit is exceeded',
    async (scope) => {
      const rateLimit = vi.fn(async () => ({
        allowed: false as const,
        scope,
        retryAfterSeconds: 42
      }))
      const getUser = vi.fn()
      const res = await handleMcpPost(
        rpcRequest(LIST, playerToken),
        buildDeps(keys, { rateLimit, getUser })
      )
      expect(res.status).toBe(429)
      expect(res.headers.get('retry-after')).toBe('42')
      expect(rateLimit).toHaveBeenCalledWith(
        expect.objectContaining({ userId: PLAYER_ID, clientId: CLIENT_ID })
      )
      expect(getUser).not.toHaveBeenCalled()
    }
  )
})

describe('protocol', () => {
  it('negotiates a supported protocol version on initialize', async () => {
    const res = await handleMcpPost(
      rpcRequest(
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'synthetic', version: '1' }
          }
        },
        playerToken
      ),
      buildDeps(keys)
    )
    const body = await rpc(res)
    expect(body.result?.protocolVersion).toBe('2025-06-18')
    expect(body.result?.capabilities).toEqual({ tools: { listChanged: false } })
  })

  it('offers the newest version for an unknown requested version', async () => {
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: { protocolVersion: '1999-01-01' }
          },
          playerToken
        ),
        buildDeps(keys)
      )
    )
    expect(body.result?.protocolVersion).toBe(MCP_PROTOCOL_VERSIONS[0])
  })

  it('answers server/discover with every supported version', async () => {
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          { jsonrpc: '2.0', id: 'd', method: 'server/discover' },
          playerToken
        ),
        buildDeps(keys)
      )
    )
    expect(body.result?.supportedVersions).toEqual([...MCP_PROTOCOL_VERSIONS])
  })

  it('accepts notifications with 202 and no body', async () => {
    const res = await handleMcpPost(
      rpcRequest(
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        playerToken
      ),
      buildDeps(keys)
    )
    expect(res.status).toBe(202)
    expect(await res.text()).toBe('')
  })

  it('rejects an unsupported MCP-Protocol-Version header', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken, { 'mcp-protocol-version': '1999-01-01' }),
      buildDeps(keys)
    )
    expect(res.status).toBe(400)
  })

  it('returns a parse error for invalid JSON', async () => {
    const res = await handleMcpPost(
      rpcRequest('{nope', playerToken),
      buildDeps(keys)
    )
    expect(res.status).toBe(400)
    expect((await rpc(res)).error?.code).toBe(-32700)
  })

  it('rejects JSON-RPC batches', async () => {
    const res = await handleMcpPost(
      rpcRequest([LIST, LIST], playerToken),
      buildDeps(keys)
    )
    expect((await rpc(res)).error?.code).toBe(-32600)
  })

  it('rejects a non-JSON content type', async () => {
    const res = await handleMcpPost(
      rpcRequest(LIST, playerToken, { 'content-type': 'text/plain' }),
      buildDeps(keys)
    )
    expect(res.status).toBe(415)
  })

  it('rejects an oversized body', async () => {
    const res = await handleMcpPost(
      rpcRequest({ ...LIST, params: { pad: 'x'.repeat(70_000) } }, playerToken),
      buildDeps(keys)
    )
    expect(res.status).toBe(413)
  })

  it('caps a streamed body that has no Content-Length', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(16_384))
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 8) controller.enqueue(chunk)
        else controller.close()
      }
    })
    const req = new Request('https://app.example.test/api/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${playerToken}`
      },
      body,
      duplex: 'half'
    } as RequestInit)
    const res = await handleMcpPost(req, buildDeps(keys))
    expect(res.status).toBe(413)
  })

  it('returns method not found for unknown methods', async () => {
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          { jsonrpc: '2.0', id: 2, method: 'resources/list' },
          playerToken
        ),
        buildDeps(keys)
      )
    )
    expect(body.error?.code).toBe(-32601)
  })
})

describe('tool contract', () => {
  const PLAYER_TOOLS = [
    'get_guild_raid_summary',
    'get_member_performance',
    'get_member_trends',
    'get_meta_teams',
    'get_guild_war_results'
  ]

  it('lists only player tools for a non-admin, all read-only', async () => {
    const body = await rpc(
      await handleMcpPost(rpcRequest(LIST, playerToken), buildDeps(keys))
    )
    const tools = body.result?.tools as Array<Record<string, any>>
    expect(tools.map((tool) => tool.name)).toEqual(PLAYER_TOOLS)
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe('object')
      expect(tool.inputSchema.additionalProperties).toBe(false)
      expect(tool.annotations).toMatchObject({
        readOnlyHint: true,
        destructiveHint: false
      })
    }
  })

  it('exposes zero mutation tools', () => {
    for (const tool of MCP_TOOLS) {
      expect(tool.name).not.toMatch(
        /create|update|delete|insert|upsert|set_|remove|write|ban|grant|revoke/iu
      )
    }
    const queries = readFileSync(path.resolve('app/lib/mcp/queries.ts'), 'utf8')
    const tools = readFileSync(path.resolve('app/lib/mcp/tools.ts'), 'utf8')
    for (const source of [queries, tools]) {
      expect(source).not.toMatch(/\.(insert|update|upsert|delete)\(/u)
    }
  })

  it('runs a player tool on the caller token client scoped to the caller guild', async () => {
    const player = fakeSupabase(playerDataResolver(OWN_GUILD))
    const userClient = vi.fn(() => player.client)
    const adminClient = vi.fn()
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('get_guild_raid_summary'), playerToken),
        buildDeps(keys, { userClient, adminClient })
      )
    )
    expect(userClient).toHaveBeenCalledWith(playerToken)
    expect(adminClient).not.toHaveBeenCalled()
    expect(body.result?.isError).toBe(false)
    const summary = body.result?.structuredContent
    expect(summary).toMatchObject({
      guild: 'Synthetic Guild',
      season: 70,
      battles: 2,
      total_damage: 4000,
      active_members: 2
    })
    expect(summary.bosses[0]).toMatchObject({
      boss: 'Synthetic Boss',
      avg_damage: 2000,
      max_hit: 3000
    })
    const guildFilters = player.queries
      .flatMap((q) => q.filters)
      .filter(([, column]) => column === 'Guild' || column === 'guild_code')
      .map(([, , value]) => value)
    expect(new Set(guildFilters)).toEqual(new Set([OWN_GUILD]))
    expect(player.queries.some((q) => q.mutation)).toBe(false)
  })

  it('does not let a player name another guild', async () => {
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          call('get_guild_war_results', { guild_code: OTHER_GUILD }),
          playerToken
        ),
        buildDeps(keys)
      )
    )
    expect(body.result?.isError).toBe(true)
    expect(body.result?.structuredContent.error).toMatch(/Invalid arguments/u)
  })

  it('returns only RLS-visible rows when the membership points elsewhere', async () => {
    // Token client that (like Postgres RLS) only exposes OWN_GUILD rows, but a
    // stale mapping names OTHER_GUILD: the tool sees nothing from OTHER_GUILD.
    const rls = playerDataResolver(OWN_GUILD)
    const player = fakeSupabase((query) =>
      query.name === 'current_user_player_mapping'
        ? { data: { guild_code: OTHER_GUILD }, error: null }
        : rls(query)
    )
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('get_guild_war_results'), playerToken),
        buildDeps(keys, { userClient: () => player.client })
      )
    )
    expect(body.result?.structuredContent.wars).toEqual([])
  })

  it.each([
    [{ limit: 0 }],
    [{ limit: 'ten' }],
    [{ season: -1 }],
    [{ unexpected: true }]
  ])('rejects malformed arguments %j as a tool error', async (args) => {
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('get_guild_war_results', args), playerToken),
        buildDeps(keys)
      )
    )
    expect(body.result?.isError).toBe(true)
  })

  it('rejects an unknown tool', async () => {
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('drop_everything'), playerToken),
        buildDeps(keys)
      )
    )
    expect(body.error).toMatchObject({ code: -32602, message: 'Unknown tool' })
  })

  it('reports a membership-less caller as a tool error', async () => {
    const player = fakeSupabase(() => ({ data: null, error: null }))
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('get_guild_raid_summary'), playerToken),
        buildDeps(keys, { userClient: () => player.client })
      )
    )
    expect(body.result?.isError).toBe(true)
    expect(body.result?.structuredContent.error).toMatch(
      /not linked to a guild/u
    )
  })
})

describe('admin tier', () => {
  let adminToken: string

  beforeAll(async () => {
    adminToken = await signToken(keys, { claims: { sub: ADMIN_ID } })
  })

  function adminDeps(overrides: Parameters<typeof buildDeps>[1] = {}) {
    const service = fakeSupabase((query) =>
      query.name === 'guild_config'
        ? {
            data: [
              {
                guild_code: OTHER_GUILD,
                display_name: 'Other',
                guild_tag: 'OTH',
                enabled: true,
                cluster_code: null
              }
            ],
            error: null
          }
        : playerDataResolver(OTHER_GUILD)(query)
    )
    const audit = vi.fn(async () => undefined)
    const verifyAdmin = vi.fn(async () => true)
    const adminClient = vi.fn(() => service.client)
    const deps = buildDeps(keys, {
      getUser: async () => fakeUser(ADMIN_ID),
      audit,
      verifyAdmin,
      adminClient,
      ...overrides
    })
    return { deps, audit, verifyAdmin, adminClient, service }
  }

  it('hides admin tools from non-admins in tools/list', async () => {
    const body = await rpc(
      await handleMcpPost(rpcRequest(LIST, playerToken), buildDeps(keys))
    )
    const names = (body.result?.tools as Array<{ name: string }>).map(
      (t) => t.name
    )
    expect(names.some((name) => name.startsWith('admin_'))).toBe(false)
  })

  it('hides admin tools when the admin lookup fails', async () => {
    const { deps } = adminDeps({
      verifyAdmin: async () => {
        throw new Error('lookup failed')
      }
    })
    const body = await rpc(
      await handleMcpPost(rpcRequest(LIST, adminToken), deps)
    )
    const names = (body.result?.tools as Array<{ name: string }>).map(
      (t) => t.name
    )
    expect(names.some((name) => name.startsWith('admin_'))).toBe(false)
  })

  it('lists admin tools for a verified admin', async () => {
    const { deps, verifyAdmin } = adminDeps()
    const body = await rpc(
      await handleMcpPost(rpcRequest(LIST, adminToken), deps)
    )
    const names = (body.result?.tools as Array<{ name: string }>).map(
      (t) => t.name
    )
    expect(names).toContain('admin_get_guild_raid_summary')
    expect(verifyAdmin).toHaveBeenCalledWith(ADMIN_ID)
  })

  it('rejects an admin tool call from a non-admin without auditing or touching the service client', async () => {
    const audit = vi.fn()
    const adminClient = vi.fn()
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          call('admin_get_guild_raid_summary', { guild_code: OTHER_GUILD }),
          playerToken
        ),
        buildDeps(keys, { audit, adminClient })
      )
    )
    expect(body.error).toMatchObject({ code: -32602, message: 'Unknown tool' })
    expect(audit).not.toHaveBeenCalled()
    expect(adminClient).not.toHaveBeenCalled()
  })

  it('re-verifies app-admin on every call and denies once it is revoked', async () => {
    const verifyAdmin = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
    const { deps, adminClient } = adminDeps({ verifyAdmin })
    const first = await rpc(
      await handleMcpPost(
        rpcRequest(call('admin_list_guilds'), adminToken),
        deps
      )
    )
    const second = await rpc(
      await handleMcpPost(
        rpcRequest(call('admin_list_guilds'), adminToken),
        deps
      )
    )
    expect(first.result?.isError).toBe(false)
    expect(second.error?.message).toBe('Unknown tool')
    expect(verifyAdmin).toHaveBeenCalledTimes(2)
    expect(adminClient).toHaveBeenCalledTimes(1)
  })

  it('fails closed when the admin lookup errors on a call', async () => {
    const { deps, adminClient, audit } = adminDeps({
      verifyAdmin: async () => {
        throw new Error('lookup failed')
      }
    })
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('admin_list_guilds'), adminToken),
        deps
      )
    )
    expect(body.error).toMatchObject({ code: -32603 })
    expect(adminClient).not.toHaveBeenCalled()
    expect(audit).not.toHaveBeenCalled()
  })

  it('audit-logs every admin call before running it', async () => {
    const { deps, audit, service } = adminDeps()
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          call('admin_get_guild_war_results', {
            guild_code: OTHER_GUILD,
            limit: 5
          }),
          adminToken,
          { 'user-agent': 'synthetic-agent/1.0' }
        ),
        deps
      )
    )
    expect(body.result?.isError).toBe(false)
    expect(audit).toHaveBeenCalledWith({
      userId: ADMIN_ID,
      clientId: CLIENT_ID,
      tool: 'admin_get_guild_war_results',
      args: { guild_code: OTHER_GUILD, limit: 5 },
      userAgent: 'synthetic-agent/1.0'
    })
    expect(
      service.queries.find((q) => q.name === 'guild_war_matches')?.filters
    ).toContainEqual(['eq', 'guild_code', OTHER_GUILD])
  })

  it('refuses the call when the audit write fails', async () => {
    const { deps, adminClient } = adminDeps({
      audit: async () => {
        throw new Error('insert failed')
      }
    })
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(call('admin_list_guilds'), adminToken),
        deps
      )
    )
    expect(body.error).toMatchObject({ code: -32603 })
    expect(adminClient).not.toHaveBeenCalled()
  })

  it('does not audit invalid admin arguments, and rejects them', async () => {
    const { deps, audit } = adminDeps()
    const body = await rpc(
      await handleMcpPost(
        rpcRequest(
          call('admin_get_guild_raid_summary', { guild_code: "x'; drop" }),
          adminToken
        ),
        deps
      )
    )
    expect(body.result?.isError).toBe(true)
    expect(audit).not.toHaveBeenCalled()
  })
})
