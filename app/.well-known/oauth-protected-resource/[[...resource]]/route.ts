import { NextResponse } from 'next/server'
import { isMcpEnabled, protectedResourceMetadata } from '@/app/lib/mcp/config'

export const dynamic = 'force-dynamic'

/** RFC 9728 metadata for the AI connector, at the root and at /api/mcp. */
export function GET() {
  if (!isMcpEnabled()) return new NextResponse(null, { status: 404 })
  return NextResponse.json(protectedResourceMetadata(), {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600'
    }
  })
}
