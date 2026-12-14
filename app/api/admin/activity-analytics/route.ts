import { NextRequest, NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { withAdminGuards } from '@/app/api/admin/_lib/with-admin-guards'

import { completeRows } from '@/app/lib/analytics/complete-rows'
import { summarizeActivity } from '@/app/lib/analytics/summarize-profile-activity'
const ADMIN_UNAUTHORIZED_METADATA = { error: 'Unauthorized' }
const ADMIN_DENIED_METADATA = { error: 'Forbidden' }
const DEFAULT_DAYS_BACK = 30
const MIN_DAYS_BACK = 1
const MAX_DAYS_BACK = 365

function parseDaysBack(raw: string | null): number {
  if (!raw) return DEFAULT_DAYS_BACK
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed)) return DEFAULT_DAYS_BACK
  return Math.min(MAX_DAYS_BACK, Math.max(MIN_DAYS_BACK, parsed))
}

export const GET = withAdminGuards(
  {
    guard: 'app-admin-session',
    unauthorizedMessage: 'Unauthorized',
    unauthorizedMetadata: ADMIN_UNAUTHORIZED_METADATA,
    deniedMessage: 'Forbidden',
    deniedMetadata: ADMIN_DENIED_METADATA
  },
  async (request: NextRequest) => {
    // RLS-bound; withAdminGuards already established the caller is an app admin.
    const supabase = await db()
    const privilegedSupabase = serviceDb()

    const searchParams = request.nextUrl.searchParams
    const guildCode = searchParams.get('guild_code')
    const clusterCode = searchParams.get('cluster_code')
    const role = searchParams.get('role')
    const daysBack = parseDaysBack(searchParams.get('days_back'))

    try {
      // Descriptive labels for the report have a different scope to the choices
      // available in the caller's session. Keep the latter on the session client.
      const [configs, guilds, names] = await Promise.all([
        completeRows(
          (from, to) =>
            privilegedSupabase
              .from('guild_config')
              .select('guild_code,display_name,cluster_code', {
                count: 'exact'
              })
              .order('guild_code')
              .range(from, to),
          (g) => g.guild_code
        ),
        completeRows(
          (from, to) =>
            supabase
              .from('guild_config')
              .select('guild_code,display_name,cluster_code', {
                count: 'exact'
              })
              .order('display_name')
              .order('guild_code')
              .range(from, to),
          (g) => g.guild_code
        ),
        completeRows(
          (from, to) =>
            supabase
              .from('clusters')
              .select('cluster_code,display_name', { count: 'exact' })
              .order('cluster_code')
              .range(from, to),
          (c) => c.cluster_code
        )
      ])
      const clusterGuilds = clusterCode
        ? configs
            .filter((g) => g.cluster_code === clusterCode)
            .map((g) => g.guild_code)
        : null
      const profiles =
        clusterGuilds?.length === 0
          ? []
          : await completeRows(
              (from, to) => {
                let query = privilegedSupabase
                  .from('player_mapping')
                  .select('id,guild_code,role,last_active_at', {
                    count: 'exact'
                  })
                  .eq('is_current', true)
                  .not('user_id', 'is', null)
                if (guildCode) query = query.eq('guild_code', guildCode)
                if (clusterGuilds) query = query.in('guild_code', clusterGuilds)
                if (role)
                  query = query.eq(
                    'role',
                    role as 'leader' | 'officer' | 'member'
                  )
                return query.order('id').range(from, to)
              },
              (row) => row.id
            )

      const report = summarizeActivity({
        profiles,
        configs,
        guilds,
        names,
        daysBack,
        now: Date.now()
      })
      return NextResponse.json({ ...report, pageViews: [] })
    } catch (err) {
      rethrowIfAppError(err)
      throw Errors.fromResponse(500, { error: 'Activity report unavailable' })
    }
  }
)
