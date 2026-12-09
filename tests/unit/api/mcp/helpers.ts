import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type JWTPayload,
  type JWTVerifyGetKey
} from 'jose'
import type { User } from '@supabase/supabase-js'
import type { McpConfig } from '@/app/lib/mcp/config'
import type { McpDependencies } from '@/app/lib/mcp/server'

/** Synthetic identities and hosts only. */
export const ISSUER = 'https://auth.example.test/auth/v1'
export const PLAYER_ID = '11111111-1111-4111-8111-111111111111'
export const ADMIN_ID = '22222222-2222-4222-8222-222222222222'
export const CLIENT_ID = '33333333-3333-4333-8333-333333333333'
export const OWN_GUILD = 'GUILDA'
export const OTHER_GUILD = 'GUILDB'

export const TEST_CONFIG: McpConfig = {
  resource: 'https://app.example.test/api/mcp',
  resourceMetadataUrl:
    'https://app.example.test/.well-known/oauth-protected-resource/api/mcp',
  issuer: ISSUER,
  jwksUrl: 'https://auth.example.test/auth/v1/.well-known/jwks.json'
}

export interface TestKeys {
  getKey: JWTVerifyGetKey
  rsa: CryptoKey
  ec: CryptoKey
  /** Not published in the JWKS. */
  rogue: CryptoKey
}

export async function createTestKeys(): Promise<TestKeys> {
  const rsa = await generateKeyPair('RS256', { extractable: true })
  const ec = await generateKeyPair('ES256', { extractable: true })
  const rogue = await generateKeyPair('RS256', { extractable: true })
  const rsaJwk = {
    ...(await exportJWK(rsa.publicKey)),
    kid: 'rsa-1',
    alg: 'RS256',
    use: 'sig'
  }
  const ecJwk = {
    ...(await exportJWK(ec.publicKey)),
    kid: 'ec-1',
    alg: 'ES256',
    use: 'sig'
  }
  return {
    getKey: createLocalJWKSet({ keys: [rsaJwk, ecJwk] }),
    rsa: rsa.privateKey,
    ec: ec.privateKey,
    rogue: rogue.privateKey
  }
}

export interface SignOptions {
  claims?: JWTPayload
  key?: CryptoKey
  alg?: 'RS256' | 'ES256'
  kid?: string
  expiresIn?: string | number
  issuer?: string
  audience?: string
}

export async function signToken(keys: TestKeys, options: SignOptions = {}) {
  const alg = options.alg ?? 'RS256'
  const key = options.key ?? (alg === 'ES256' ? keys.ec : keys.rsa)
  return new SignJWT({
    role: 'authenticated',
    client_id: CLIENT_ID,
    ...options.claims
  })
    .setProtectedHeader({
      alg,
      kid: options.kid ?? (alg === 'ES256' ? 'ec-1' : 'rsa-1'),
      typ: 'JWT'
    })
    .setSubject((options.claims?.sub as string | undefined) ?? PLAYER_ID)
    .setIssuer(options.issuer ?? ISSUER)
    .setAudience(options.audience ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '10m')
    .sign(key)
}

function b64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

/** Hand-built token with an arbitrary header, for `alg: none` and HS256 confusion. */
export function forgeToken(
  header: Record<string, unknown>,
  signature = ''
): string {
  const now = Math.floor(Date.now() / 1000)
  return `${b64url(header)}.${b64url({
    sub: PLAYER_ID,
    iss: ISSUER,
    aud: 'authenticated',
    role: 'authenticated',
    client_id: CLIENT_ID,
    iat: now,
    exp: now + 600
  })}.${signature}`
}

export function fakeUser(id: string, email = 'player@example.test'): User {
  return {
    id,
    email,
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: new Date(0).toISOString()
  } as User
}

type Filter = [op: string, column: string, value: unknown]

export interface CapturedQuery {
  kind: 'from' | 'rpc'
  name: string
  filters: Filter[]
  args?: Record<string, unknown>
  mutation?: string
}

type QueryHandler = (query: CapturedQuery) => { data: unknown; error: unknown }

/** Chainable PostgREST stand-in that records every filter and refuses writes. */
export function fakeSupabase(resolve: QueryHandler) {
  const queries: CapturedQuery[] = []

  function builder(query: CapturedQuery) {
    queries.push(query)
    const settle = () => Promise.resolve(resolve(query))
    const chain: Record<string, unknown> = {}
    for (const op of ['eq', 'gte', 'lte', 'in', 'neq', 'is']) {
      chain[op] = (column: string, value: unknown) => {
        query.filters.push([op, column, value])
        return chain
      }
    }
    for (const op of ['select', 'order', 'range', 'limit', 'or']) {
      chain[op] = () => chain
    }
    for (const op of ['insert', 'update', 'delete', 'upsert']) {
      chain[op] = () => {
        query.mutation = op
        return chain
      }
    }
    chain.maybeSingle = () => settle()
    chain.single = () => settle()
    chain.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
      settle().then(ok, bad)
    return chain
  }

  const client = {
    from: (name: string) => builder({ kind: 'from', name, filters: [] }),
    rpc: (name: string, args: Record<string, unknown>) =>
      builder({ kind: 'rpc', name, filters: [], args })
  }
  return { client: client as never, queries }
}

/** Emulates RLS for a token client: only the owner's guild rows are visible. */
export function playerDataResolver(guild: string): QueryHandler {
  return (query) => {
    const guildFilter = query.filters.find(
      ([op, column]) =>
        op === 'eq' && (column === 'Guild' || column === 'guild_code')
    )?.[2]
    if (query.name === 'current_user_player_mapping') {
      return { data: { guild_code: guild }, error: null }
    }
    if (query.name === 'guild_config') {
      return {
        data: {
          display_name: 'Synthetic Guild',
          guild_tag: 'SYN',
          guild_code: guild
        },
        error: null
      }
    }
    if (guildFilter !== undefined && guildFilter !== guild) {
      return { data: [], error: null }
    }
    if (query.name === 'EOT_GR_data') {
      if (query.filters.every(([op]) => op === 'eq')) {
        return { data: [{ season_num: 70 }], error: null }
      }
      return {
        data: [
          {
            Name: 'Synthetic Boss',
            rarity: 'Legendary',
            tier: 4,
            set: 1,
            damageDealt: 1000,
            displayName: 'Alpha',
            season_num: 70
          },
          {
            Name: 'Synthetic Boss',
            rarity: 'Legendary',
            tier: 4,
            set: 1,
            damageDealt: 3000,
            displayName: 'Beta',
            season_num: 70
          }
        ],
        error: null
      }
    }
    if (query.name === 'guild_war_matches') {
      return {
        data: [
          {
            war_season: 9,
            war_status: 'completed',
            war_result: 'win',
            guild_score: 10,
            opponent_score: 5,
            opponent_guild_name: 'Synthetic Rival',
            battlefield_level: 3,
            war_start_date: null,
            war_end_date: null
          }
        ],
        error: null
      }
    }
    return { data: [], error: null }
  }
}

export function buildDeps(
  keys: TestKeys,
  overrides: Partial<McpDependencies> = {}
): McpDependencies {
  const player = fakeSupabase(playerDataResolver(OWN_GUILD))
  return {
    config: () => TEST_CONFIG,
    getKey: () => keys.getKey,
    getUser: async () => fakeUser(PLAYER_ID),
    assertUnbanned: async () => undefined,
    rateLimit: async () => ({ allowed: true }),
    verifyAdmin: async () => false,
    audit: async () => undefined,
    userClient: () => player.client,
    adminClient: () => {
      throw new Error('admin client must not be used')
    },
    ...overrides
  }
}

export function rpcRequest(
  body: unknown,
  token: string | null,
  headers: Record<string, string> = {}
): Request {
  return new Request('https://app.example.test/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  })
}

export function call(name: string, args: unknown = {}, id = 1) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args }
  }
}
