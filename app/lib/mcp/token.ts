import 'server-only'

import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey
} from 'jose'
import { MCP_TOKEN_AUDIENCE } from './config'

/** Asymmetric only: rejects `none`, HS256 and any key-confusion downgrade. */
export const MCP_ALLOWED_ALGORITHMS = ['RS256', 'ES256'] as const

const MAX_TOKEN_LENGTH = 8192
const CLOCK_TOLERANCE_SECONDS = 30
const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/u
const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu
const CLIENT_ID_SHAPE = /^[A-Za-z0-9._:-]{1,128}$/u

export interface VerifiedMcpToken {
  userId: string
  clientId: string
  expiresAt: number
  token: string
}

export type McpTokenFailure = 'missing' | 'malformed' | 'invalid'

export class McpTokenError extends Error {
  constructor(readonly reason: McpTokenFailure) {
    super(`MCP access token ${reason}`)
    this.name = 'McpTokenError'
  }
}

/** Returns the compact JWS from `Authorization: Bearer ...`, or throws a typed error. */
export function extractBearerToken(header: string | null): string {
  if (!header) throw new McpTokenError('missing')
  const match = /^Bearer[ ]+(\S+)$/iu.exec(header.trim())
  const token = match?.[1]
  if (!token || token.length > MAX_TOKEN_LENGTH || !JWT_SHAPE.test(token)) {
    throw new McpTokenError('malformed')
  }
  return token
}

function readClientId(payload: JWTPayload): string | null {
  const candidate = payload.client_id ?? payload.azp
  return typeof candidate === 'string' && CLIENT_ID_SHAPE.test(candidate)
    ? candidate
    : null
}

export interface VerifyMcpTokenOptions {
  getKey: JWTVerifyGetKey
  issuer: string
  audience?: string
  currentDate?: Date
}

/**
 * Verifies signature, algorithm, issuer, audience and lifetime, then requires
 * a UUID subject, the `authenticated` role and an OAuth client id. Plain web
 * session tokens carry no client id, so they cannot be replayed here.
 */
export async function verifyMcpAccessToken(
  token: string,
  options: VerifyMcpTokenOptions
): Promise<VerifiedMcpToken> {
  let payload: JWTPayload
  try {
    ;({ payload } = await jwtVerify(token, options.getKey, {
      algorithms: [...MCP_ALLOWED_ALGORITHMS],
      issuer: options.issuer,
      audience: options.audience ?? MCP_TOKEN_AUDIENCE,
      requiredClaims: ['exp', 'iat', 'sub'],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      currentDate: options.currentDate
    }))
  } catch {
    throw new McpTokenError('invalid')
  }

  const clientId = readClientId(payload)
  if (
    typeof payload.sub !== 'string' ||
    !UUID_SHAPE.test(payload.sub) ||
    payload.role !== 'authenticated' ||
    typeof payload.exp !== 'number' ||
    !clientId
  ) {
    throw new McpTokenError('invalid')
  }

  return {
    userId: payload.sub.toLowerCase(),
    clientId,
    expiresAt: payload.exp,
    token
  }
}

let cachedJwks: { url: string; getKey: JWTVerifyGetKey } | null = null

/** One cached key set per process; jose bounds refetches with its cooldown. */
export function getRemoteJwks(url: string): JWTVerifyGetKey {
  if (cachedJwks?.url !== url) {
    cachedJwks = {
      url,
      getKey: createRemoteJWKSet(new URL(url), {
        timeoutDuration: 3_000,
        cooldownDuration: 30_000,
        cacheMaxAge: 10 * 60_000
      })
    }
  }
  return cachedJwks.getKey
}
