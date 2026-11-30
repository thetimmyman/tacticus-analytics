import { NextRequest, NextResponse } from 'next/server'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import { db } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'
import { apiSecurityMiddleware } from '@/app/lib/middleware/api-security-middleware'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'

export const dynamic = 'force-dynamic'

/**
 * Live meta counts for the War Room: one row in public.war_meta_insights,
 * rebuilt hourly by pg_cron from recorded battles (refresh_war_meta_insights).
 * It holds counts per team type, MoW, matchup and battlefield level only, so
 * any active member may read it; RLS grants SELECT to authenticated sessions.
 */
export const GET = withErrorHandler(async (request: NextRequest) => {
  const limited = await apiSecurityMiddleware(request)
  if (limited) return limited
  await requireActiveMembershipForApi()

  const supabase = await db()
  const { data, error } = await supabase
    .from('war_meta_insights')
    .select('snapshot, refreshed_at')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw Errors.database('Failed to load meta insights')
  const row = data
  return NextResponse.json(
    { snapshot: row?.snapshot ?? null, refreshedAt: row?.refreshed_at ?? null },
    { headers: { 'Cache-Control': 'private, max-age=300' } }
  )
})
