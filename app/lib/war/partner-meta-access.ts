import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { requireBearerSecret } from '@/app/lib/auth/require-header-secret'

/**
 * Partner war meta: calculated guild war statistics for an external reader
 * holding PARTNER_WAR_META_API_KEY. The routes under /api/wars/partner/v1
 * serve aggregates keyed by hero ids only, never war, battle, guild or player
 * rows. A new field here is a decision about what leaves the site.
 */
export const PARTNER_WAR_META_KEY_ENV = 'PARTNER_WAR_META_API_KEY'

/** Largest page a partner request can ask for. */
export const PARTNER_WAR_META_MAX_LIMIT = 500

/** Fail-closed: 500 when the key is unset, 401 on a missing or wrong key. */
export function requirePartnerWarMetaKey(
  request: NextRequest,
  endpoint: string
): void {
  requireBearerSecret(request, {
    secret: process.env[PARTNER_WAR_META_KEY_ENV],
    envVarName: PARTNER_WAR_META_KEY_ENV,
    endpoint
  })
}

/** Positive integer `limit`, default 100, never above the partner maximum. */
export function partnerLimit(searchParams: URLSearchParams): number {
  const parsed = Number.parseInt(searchParams.get('limit') ?? '', 10)
  const limit = Number.isFinite(parsed) && parsed > 0 ? parsed : 100
  return Math.min(limit, PARTNER_WAR_META_MAX_LIMIT)
}

/**
 * Where the numbers come from, sent with every response so the reader never
 * mistakes them for a single-source sample.
 */
export const PARTNER_WAR_META_SOURCES = [
  'recorded_guild_war_battles',
  'tacticus.xyz_public_statistics'
] as const

export function partnerJson(body: Record<string, unknown>): NextResponse {
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'private, no-store' }
  })
}
