import { describe, it, expect, vi, beforeEach } from 'vitest'

type Result = { data: unknown; error: unknown }

/** Chainable query stub: every builder method returns itself; awaiting it yields `result`. */
function query(result: Result, calls: string[] = []) {
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'not', 'order', 'limit']) {
    chain[m] = vi.fn((...args: unknown[]) => {
      calls.push(`${m}:${JSON.stringify(args)}`)
      return chain
    })
  }
  chain.maybeSingle = vi.fn(async () => result)
  chain.insert = vi.fn(async (row: unknown) => {
    calls.push(`insert:${JSON.stringify(row)}`)
    return result
  })
  chain.then = (resolve: (r: Result) => unknown) => resolve(result)
  return chain
}

function jwt(payload: Record<string, unknown>): string {
  const enc = (v: unknown) =>
    Buffer.from(JSON.stringify(v)).toString('base64url')
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.c2lnbmF0dXJl`
}

const PLAYER = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'p@example.test'
}
const ADMIN = {
  id: '00000000-0000-4000-8000-000000000002',
  email: 'a@example.test'
}
const CLIENT = '00000000-0000-4000-8000-0000000000c1'
const OWN_GUILD = 'SYNTH01'
const OTHER_GUILD = 'SYNTH02'

const playerToken = jwt({
  sub: PLAYER.id,
  client_id: CLIENT,
  role: 'authenticated'
})
const adminToken = jwt({
  sub: ADMIN.id,
  client_id: CLIENT,
  role: 'authenticated'
})

let users: Map<string, typeof PLAYER>
let userRpc: ReturnType<typeof vi.fn>
let serviceRpc: ReturnType<typeof vi.fn>
let adminFlag: Result
let auditResult: Result
let auditCalls: string[]
let banned: boolean
let rateAllowed: Record<string, boolean>
let rateKeys: string[]

describe('/api/mcp', () => {
  let POST: (r: Request) => Promise<Response>
  let GET: () => Response
  let metadataGET: () => Response

  beforeEach(async () => {
    vi.resetModules()

    users = new Map([
      [playerToken, PLAYER],
      [adminToken, ADMIN]
    ])
    userRpc = vi.fn(async () => ({ data: [{ total_damage: 10 }], error: null }))
    serviceRpc = vi.fn(async () => ({
      data: [{ total_damage: 99 }],
      error: null
    }))
    adminFlag = { data: { is_app_admin: false }, error: null }
    auditResult = { data: null, error: null }
    auditCalls = []
    banned = false
    rateAllowed = {}
    rateKeys = []

    vi.stubEnv('AI_CONNECTOR_ENABLED', 'true')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example.test')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://auth.example.test')

    vi.doMock('@/app/lib/db', () => ({
      dbForAccessToken: (token: string) => {
        const user = users.get(token)
        return {
          auth: {
            getUser: vi.fn(async () =>
              user
                ? { data: { user }, error: null }
                : { data: { user: null }, error: { message: 'invalid JWT' } }
            )
          },
          from: vi.fn((table: string) =>
            table === 'meta_teams'
              ? query({ data: [{ team_name: 'Synthetic' }], error: null })
              : query({
                  data: user
                    ? {
                        display_name: 'Player',
                        guild_code: OWN_GUILD,
                        role: 'member'
                      }
                    : null,
                  error: null
                })
          ),
          rpc: userRpc
        }
      },
      serviceDb: () => ({
        from: vi.fn((table: string) => {
          if (table === 'player_mapping') return query(adminFlag)
          if (table === 'audit_logs') return query(auditResult, auditCalls)
          return query({ data: [], error: null })
        }),
        rpc: serviceRpc
      })
    }))
    vi.doMock('@/app/lib/auth/user-bans', () => ({
      findActiveBanForAuthUser: vi.fn(async () =>
        banned ? { id: 'ban' } : null
      )
    }))
    vi.doMock('@/app/lib/middleware/rate-limit', () => ({
      checkRateLimit: vi.fn(async (key: string) => {
        rateKeys.push(key)
        const allowed = rateAllowed[key.split(':')[0]] ?? true
        return {
          allowed,
          remaining: allowed ? 1 : 0,
          resetTime: Date.now() + 30_000,
          headers: {}
        }
      })
    }))
    vi.doMock('@/app/lib/data/get-latest-season', () => ({
      getLatestSeason: vi.fn(async () => '71')
    }))
    vi.doMock('@/app/lib/logging', async (importOriginal) => ({
      ...(await importOriginal<typeof import('@/app/lib/logging')>()),
      createComponentLogger: vi.fn(() => ({
        error: vi.fn(),
        info: vi.fn(),
        debug: vi.fn(),
        warn: vi.fn()
      }))
    }))

    const route = await import('@/app/api/mcp/route')
    POST = route.POST as unknown as (r: Request) => Promise<Response>
    GET = route.GET
    metadataGET = (
      await import('@/app/.well-known/oauth-protected-resource/[[...resource]]/route')
    ).GET
  })

  function rpc(body: unknown, token: string | null = playerToken) {
    return POST(
      new Request('https://site.example.test/api/mcp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(body)
      })
    )
  }

  function call(
    name: string,
    args: Record<string, unknown> = {},
    token?: string
  ) {
    return rpc(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args }
      },
      token
    )
  }

  describe('availability', () => {
    it('is dark until the connector is enabled', async () => {
      vi.stubEnv('AI_CONNECTOR_ENABLED', '')
      expect(
        (await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' })).status
      ).toBe(404)
      expect(metadataGET().status).toBe(404)
    })

    it('serves protected-resource metadata naming the auth server', async () => {
      const body = await metadataGET().json()
      expect(body.resource).toBe('https://site.example.test/api/mcp')
      expect(body.authorization_servers).toEqual([
        'https://auth.example.test/auth/v1'
      ])
    })

    it('refuses GET (no server stream)', () => {
      expect(GET().status).toBe(405)
    })
  })

  describe('token rejection', () => {
    it('challenges a request without a token', async () => {
      const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, null)
      expect(res.status).toBe(401)
      const header = res.headers.get('www-authenticate') ?? ''
      expect(header).toContain(
        'resource_metadata="https://site.example.test/.well-known/oauth-protected-resource/api/mcp"'
      )
      expect(header).not.toContain('invalid_token')
    })

    it('rejects a token the auth server does not accept', async () => {
      const res = await rpc(
        { jsonrpc: '2.0', id: 1, method: 'ping' },
        jwt({ sub: 'x' })
      )
      expect(res.status).toBe(401)
      expect(res.headers.get('www-authenticate')).toContain(
        'error="invalid_token"'
      )
    })

    it('rejects a browser session token (no OAuth client)', async () => {
      const sessionToken = jwt({ sub: PLAYER.id, role: 'authenticated' })
      users.set(sessionToken, PLAYER)
      const res = await rpc(
        { jsonrpc: '2.0', id: 1, method: 'ping' },
        sessionToken
      )
      expect(res.status).toBe(401)
    })

    it('rejects a token whose subject differs from the verified user', async () => {
      const forged = jwt({ sub: ADMIN.id, client_id: CLIENT })
      users.set(forged, PLAYER)
      expect(
        (await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, forged)).status
      ).toBe(401)
    })

    it('refuses a suspended account', async () => {
      banned = true
      expect(
        (await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' })).status
      ).toBe(403)
    })
  })

  describe('rate limits', () => {
    it('limits per user and per client on separate keys', async () => {
      await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' })
      expect(rateKeys).toEqual([
        `mcp-user:${PLAYER.id}`,
        `mcp-client:${CLIENT}`
      ])
    })

    it.each(['mcp-user', 'mcp-client'])(
      'returns 429 when %s is exhausted',
      async (key) => {
        rateAllowed[key] = false
        const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' })
        expect(res.status).toBe(429)
        expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0)
      }
    )
  })

  describe('protocol', () => {
    it('negotiates initialize and acknowledges notifications', async () => {
      const init = await (
        await rpc({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-06-18', capabilities: {} }
        })
      ).json()
      expect(init.result.protocolVersion).toBe('2025-06-18')
      expect(init.result.capabilities.tools).toBeDefined()
      const note = await rpc({
        jsonrpc: '2.0',
        method: 'notifications/initialized'
      })
      expect(note.status).toBe(202)
    })

    it('lists only read-only tools', async () => {
      const body = await (
        await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      ).json()
      const tools = body.result.tools as Array<{
        name: string
        annotations: { readOnlyHint: boolean }
      }>
      expect(tools.length).toBeGreaterThan(3)
      expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true)
    })

    it('rejects invalid arguments and batches', async () => {
      const bad = await (
        await call('get_guild_raid_summary', { season: 'DROP' })
      ).json()
      expect(bad.error.code).toBe(-32602)
      const batch = await rpc([{ jsonrpc: '2.0', id: 1, method: 'ping' }])
      expect(batch.status).toBe(400)
    })
  })

  describe('tier isolation', () => {
    it('reads the caller guild through the caller RLS client', async () => {
      const body = await (await call('get_guild_raid_summary')).json()
      expect(body.result.isError).toBe(false)
      expect(userRpc).toHaveBeenCalledWith('get_guild_season_summary', {
        p_guild_code: OWN_GUILD,
        p_season: '71'
      })
      expect(serviceRpc).not.toHaveBeenCalled()
      expect(auditCalls).toEqual([])
    })

    it('refuses another guild to a player, without reading or auditing', async () => {
      const body = await (
        await call('get_guild_raid_summary', { guild: OTHER_GUILD })
      ).json()
      expect(body.result.isError).toBe(true)
      expect(userRpc).not.toHaveBeenCalled()
      expect(serviceRpc).not.toHaveBeenCalled()
      expect(auditCalls).toEqual([])
    })

    it('lets a current app admin read another guild, audited first', async () => {
      adminFlag = { data: { is_app_admin: true }, error: null }
      const body = await (
        await call('get_guild_raid_summary', { guild: OTHER_GUILD }, adminToken)
      ).json()
      expect(body.result.isError).toBe(false)
      expect(body.result.structuredContent.guild).toBe(OTHER_GUILD)
      expect(serviceRpc).toHaveBeenCalledWith('get_guild_season_summary', {
        p_guild_code: OTHER_GUILD,
        p_season: '71'
      })
      expect(
        auditCalls.some(
          (c) => c.startsWith('insert:') && c.includes(OTHER_GUILD)
        )
      ).toBe(true)
    })

    it('fails closed when the admin lookup errors', async () => {
      adminFlag = { data: null, error: { message: 'down' } }
      const body = await (
        await call('get_guild_raid_summary', { guild: OTHER_GUILD }, adminToken)
      ).json()
      expect(body.result.isError).toBe(true)
      expect(serviceRpc).not.toHaveBeenCalled()
    })

    it('refuses an admin read when the audit row cannot be written', async () => {
      adminFlag = { data: { is_app_admin: true }, error: null }
      auditResult = { data: null, error: { message: 'insert failed' } }
      const body = await (
        await call('get_guild_raid_summary', { guild: OTHER_GUILD }, adminToken)
      ).json()
      expect(body.result.isError).toBe(true)
      expect(serviceRpc).not.toHaveBeenCalled()
    })

    it('keeps list_guilds to app admins', async () => {
      const body = await (await call('list_guilds')).json()
      expect(body.result.isError).toBe(true)
    })
  })
})
