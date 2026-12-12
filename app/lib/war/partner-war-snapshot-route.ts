import type { NextRequest } from 'next/server'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { requireBearerSecret } from '@/app/lib/auth/require-header-secret'
import { partnerJson } from '@/app/lib/war/partner-meta-access'
import { loadPartnerWarSnapshot } from '@/app/lib/war/partner-war-snapshot'

function unavailable() {
  return Response.json(
    { error: 'War snapshot unavailable' },
    {
      status: 503,
      headers: { 'Cache-Control': 'private, no-store' }
    }
  )
}

export function partnerWarSnapshotRoute(kind: 'exports' | 'attempts') {
  return withErrorHandler(async (request: NextRequest) => {
    const secret = process.env.PARTNER_WAR_SNAPSHOT_API_KEY
    if (!secret || secret === process.env.PARTNER_WAR_META_API_KEY)
      return unavailable()
    requireBearerSecret(request, {
      secret,
      envVarName: 'PARTNER_WAR_SNAPSHOT_API_KEY',
      endpoint: '/api/wars/partner/v1/' + kind
    })
    const snapshot = await loadPartnerWarSnapshot()?.catch(() => undefined)
    if (!snapshot) return unavailable()
    if (kind === 'exports') return partnerJson({ exports: [snapshot.metadata] })
    const query = request.nextUrl.searchParams
    const digest = query.get('snapshot')
    const offset = query.get('offset') ?? '0'
    const limit = query.get('limit') ?? '200'
    if (
      !digest ||
      !/^[a-f0-9]{64}$/.test(digest) ||
      !/^(0|[1-9][0-9]{0,4})$/.test(offset) ||
      !/^[1-9][0-9]{0,2}$/.test(limit) ||
      Number(limit) > 500
    ) {
      return Response.json(
        { error: 'Expected snapshot digest, offset 0–99999, limit 1–500' },
        {
          status: 400,
          headers: { 'Cache-Control': 'private, no-store' }
        }
      )
    }
    if (digest !== snapshot.metadata.snapshot) {
      return Response.json(
        { error: 'Snapshot no longer available; reload exports' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store' }
        }
      )
    }
    const end = Number(offset) + Number(limit)
    return partnerJson({
      snapshot: digest,
      season: snapshot.metadata.season,
      offset: Number(offset),
      nextOffset: end < snapshot.rows.length ? end : null,
      attempts: snapshot.rows.slice(Number(offset), end)
    })
  })
}
