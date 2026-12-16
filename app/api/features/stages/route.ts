import { NextResponse } from 'next/server'
import { db } from '@/app/lib/db'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { logger } from '@/app/lib/logging'
import { OUTBOUND_KILL_SWITCH_KEY } from '@/supabase/functions/_shared/outbound-kill-switch-core'

export const GET = withErrorHandler(async () => {
  try {
    const supabase = await db()

    const { data: features, error } = await supabase
      .from('feature_releases')
      .select('feature_key, release_stage')

    if (error) {
      logger.error({ err: error }, 'Feature stage query failed')
      throw Errors.database()
    }

    const stages: Record<string, string> = {}
    for (const feature of features || []) {
      // Operator infrastructure, not a product feature: not published.
      if (feature.feature_key === OUTBOUND_KILL_SWITCH_KEY) continue
      stages[feature.feature_key] = feature.release_stage
    }

    return NextResponse.json(stages, {
      headers: {
        'Cache-Control': 'private, max-age=60, stale-while-revalidate=300'
      }
    })
  } catch (err) {
    rethrowIfAppError(err)
    logger.error({ err }, 'Feature stage lookup failed')
    throw Errors.internal()
  }
})
